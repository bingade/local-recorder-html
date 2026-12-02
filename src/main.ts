// SPDX-License-Identifier: MPL-2.0
import { CODECS, loadSettings, saveSettings, validateSettings, estimatedMB, elapsed, type Settings, type Codec } from './settings.ts';
import { codecChoices, environmentProblems } from './codecs.ts';
import { chooseFile, message } from './file.ts';
import { Lifecycle, type State } from './lifecycle.ts';
import { prepareRecording, type RecordingInfo } from './recorder.ts';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => $<HTMLInputElement>(id);
const select = (id: string) => $<HTMLSelectElement>(id);
const button = (id: string) => $<HTMLButtonElement>(id);
let handle: FileSystemFileHandle | undefined;
let probing = false;
let probeGeneration = 0;
let environment = environmentProblems();
let info: RecordingInfo = { width: 0, height: 0, audio: '', frames: 0, bytes: 0 };
let started = 0;
let stopped = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let pickerBusy = false;
const names: Record<State, string> = { idle: 'Ready', preparing: 'Preparing…', recording: 'Recording', saving: 'Saving…', saved: 'Save complete', error: 'Error' };
const preferences = { 'prefer-hardware': 'Hardware preferred', 'no-preference': 'Automatic', 'prefer-software': 'Software preferred' };
function read(): Settings {
  return validateSettings({ source: select('source').value, systemAudio: input('systemAudio').checked,
    microphone: input('microphone').checked, micDevice: select('micDevice').value, codec: select('codec').value,
    acceleration: select('acceleration').value, resolution: select('resolution').value,
    fps: Number(select('fps').value), mbps: Number(input('mbps').value),
    startDelay: Number(input('startDelay').value), trimEnd: Number(input('trimEnd').value) });
}
function showError(text: string) { $('message').textContent = text; $('message').hidden = !text; }
function refresh() {
  const busy = machine.busy;
  $<HTMLFieldSetElement>('controls').disabled = busy || pickerBusy;
  button('start').disabled = busy || pickerBusy || probing || !!environment || !handle || !!select('codec').selectedOptions[0]?.disabled;
  button('stop').disabled = !['preparing', 'recording'].includes(machine.state);
}
function stats() {
  const seconds = started ? ((stopped || performance.now()) - started) / 1000 : 0;
  $('timer').textContent = elapsed(seconds);
  $('stats').textContent = `${preferences[select('acceleration').value as Settings['acceleration']]} · Actual encoder: not verified${info.width ? ` · ${info.width} × ${info.height} · ${info.frames} encoded frames · ${(info.bytes / 1e6).toFixed(2)} MB written` : ''}${info.trimmedSeconds ? ` · End trimmed: ${info.trimmedSeconds} s` : ''}`;
  $('audioStatus').textContent = info.audio ? `Audio: ${info.audio}` : `Audio: ${input('systemAudio').checked || input('microphone').checked ? 'requested, not acquired' : 'none requested'}`;
}
const machine = new Lifecycle((state, error) => {
  $('state').textContent = names[state];
  if (state === 'recording') { started = performance.now(); timer = setInterval(stats, 500); }
  if (state === 'saving' && started) stopped = performance.now();
  if (!['preparing', 'recording'].includes(state)) { clearInterval(timer); timer = undefined; stats(); }
  if (state === 'error') showError(message(error));
  if (state === 'idle' && error) showError(`Preparation canceled. ${error instanceof Error ? error.message : ''}`);
  if (state === 'saved') { handle = undefined; $('output').textContent = 'Saved. Choose a new output file for the next recording.'; }
  refresh();
});
for (const [value, entry] of Object.entries(CODECS)) select('codec').add(new Option(entry.label, value));
const initial = loadSettings();
for (const [id, value] of Object.entries(initial)) {
  if (typeof value === 'boolean') input(id).checked = value;
  else if (id !== 'micDevice') (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value = String(value);
}
let preferredMic = initial.micDevice;
async function microphones() {
  $('micRow').hidden = !input('microphone').checked;
  if (!input('microphone').checked) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const selected = select('micDevice').value || preferredMic;
    select('micDevice').replaceChildren(new Option('Default microphone', ''));
    devices.filter(device => device.kind === 'audioinput').forEach((device, i) => select('micDevice').add(new Option(device.label || `Microphone ${i + 1} (name after permission)`, device.deviceId)));
    if ([...select('micDevice').options].some(o => o.value === selected)) select('micDevice').value = selected;
  } catch { /* Default input stays available; permission is requested on Start only. */ }
}
async function updateChoices() {
  const generation = ++probeGeneration;
  let settings: Settings;
  try { settings = read(); } catch (error) { showError(String(error)); return; }
  saveSettings(settings);
  $('codecDescription').textContent = CODECS[settings.codec].description;
  $('estimate').textContent = `≈ ${Math.round(estimatedMB(settings.mbps, 3600, settings.systemAudio || settings.microphone))} MB/hour (VBR estimate, including requested audio)`;
  probing = true; refresh();
  const choices = await codecChoices(settings);
  if (generation !== probeGeneration) return;
  choices.forEach(({ codec, supported, reason }) => {
    const option = [...select('codec').options].find(o => o.value === codec)!;
    option.disabled = !supported;
    option.textContent = `${CODECS[codec].label}${supported ? '' : ` — ${reason}`}`;
  });
  $('capabilities').textContent = '720p capability check complete. Actual source size and audio are checked again before encoding. VBR · 2-second keyframes · no upscaling.';
  probing = false; stats(); refresh();
}
select('codec').addEventListener('change', () => { handle = undefined; $('output').textContent = 'Codec changed. Choose the output file again.'; });
$('settings').addEventListener('change', () => { void microphones(); void updateChoices(); });
button('choose').addEventListener('click', async () => {
  if (pickerBusy || machine.busy) return;
  pickerBusy = true; refresh();
  try { handle = await chooseFile(read().codec); $('output').textContent = handle.name; showError(''); }
  catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) showError(message(error)); }
  finally { pickerBusy = false; refresh(); }
});
$('settings').addEventListener('submit', event => {
  event.preventDefault();
  if (!handle || probing || environment || machine.busy) return;
  let settings: Settings;
  try { settings = read(); } catch (error) { showError(String(error)); return; }
  const destination = handle;
  info = { width: 0, height: 0, frames: 0, bytes: 0, audio: '' }; started = 0; stopped = 0;
  $('timer').textContent = elapsed(0); showError('');
  void machine.start(signal => prepareRecording(settings, destination, signal, error => { void (error ? machine.fail(error) : machine.stop()); }, info,
    remaining => { $('state').textContent = remaining ? `Starting in ${remaining} s…` : names.preparing; }));
});
button('stop').addEventListener('click', () => { void machine.stop(); });
window.addEventListener('beforeunload', event => { if (machine.busy) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('pagehide', () => { if (machine.busy) void machine.fail(new Error('Page closed before recording was saved.')); });
if (environment) { $('environment').hidden = false; $('environment').textContent = environment; button('choose').disabled = true; }
navigator.mediaDevices?.addEventListener('devicechange', () => { if (!machine.busy) void microphones(); });
void microphones(); void updateChoices(); refresh();
