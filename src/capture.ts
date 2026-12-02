// SPDX-License-Identifier: MPL-2.0
// Adapted from Captura Web recorder-api.ts and audio-mixer.ts, MathewSachin and contributors.
import type { Settings } from './settings.ts';
export type Capture = { video: MediaStreamVideoTrack; audio?: MediaStreamAudioTrack; audioLabel: string; dispose(): Promise<void> };
export async function capture(settings: Settings, signal: AbortSignal, onEnded: (error?: Error) => void): Promise<Capture> {
  const streams: MediaStream[] = [];
  let context: AudioContext | undefined;
  const listeners: Array<() => void> = [];
  const dispose = async () => {
    listeners.splice(0).forEach(remove => remove());
    streams.forEach(stream => stream.getTracks().forEach(track => track.stop()));
    if (context && context.state !== 'closed') await context.close();
  };
  const check = () => { signal.throwIfAborted(); };
  try {
    // Must be the first asynchronous call: native picker requires the Start click's transient activation.
    const screen = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: settings.source, frameRate: { ideal: settings.fps } },
      audio: settings.systemAudio ? { sampleRate: 48_000, channelCount: 2 } : false,
      systemAudio: settings.systemAudio ? 'include' : 'exclude',
      selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude',
    } as DisplayMediaStreamOptions);
    streams.push(screen); check();
    const video = screen.getVideoTracks()[0];
    if (!video || video.readyState !== 'live') throw new Error('The selected source has no live video track.');
    video.contentHint = 'detail';
    const watch = (track: MediaStreamTrack, callback: () => void) => {
      track.addEventListener('ended', callback, { once: true });
      listeners.push(() => track.removeEventListener('ended', callback));
    };
    watch(video, () => onEnded());
    await video.applyConstraints({ frameRate: { max: settings.fps } }); check();
    const audioTracks: MediaStreamAudioTrack[] = [];
    const missing: string[] = [];
    if (settings.systemAudio) {
      if (screen.getAudioTracks()[0]) audioTracks.push(screen.getAudioTracks()[0]);
      else missing.push('System audio was not provided. Enable Share system/tab audio in the browser picker when available. Window audio depends on browser/OS.');
    } else screen.getAudioTracks().forEach(track => track.stop());
    if (settings.microphone) {
      try {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: {
          ...(settings.micDevice ? { deviceId: { exact: settings.micDevice } } : {}),
          sampleRate: 48_000, channelCount: 2, echoCancellation: true,
        }, video: false });
        streams.push(mic); check();
        const track = mic.getAudioTracks()[0];
        if (track) audioTracks.push(track); else missing.push('Microphone returned no audio track.');
      } catch (error) {
        check(); missing.push(`Microphone unavailable: ${error instanceof Error ? error.message : error}.`);
      }
    }
    if (missing.length && !window.confirm(`${missing.join('\n\n')}\n\nContinue with ${audioTracks.length ? 'the remaining audio source' : 'NO AUDIO'}? Cancel to release capture and retry.`)) {
      throw new DOMException('Missing audio was not accepted.', 'AbortError');
    }
    check();
    let audio = audioTracks[0];
    if (audioTracks.length > 1) {
      context = new AudioContext({ sampleRate: 48_000 });
      await context.resume(); check();
      const destination = context.createMediaStreamDestination();
      destination.channelCount = 2;
      for (const track of audioTracks) {
        const source = context.createMediaStreamSource(new MediaStream([track]));
        const gain = context.createGain();
        gain.gain.value = 0.5;
        source.connect(gain).connect(destination); // Never connect the microphone to speakers.
      }
      streams.push(destination.stream);
      audio = destination.stream.getAudioTracks()[0];
    }
    audioTracks.forEach(track => watch(track, () => onEnded(new Error('An audio source ended. Recording stopped to avoid silent audio loss.'))));
    if (video.readyState !== 'live' || audioTracks.some(track => track.readyState !== 'live')) throw new Error('A capture source ended during preparation.');
    return { video, audio, audioLabel: audioTracks.length === 2 ? 'System + microphone (mixed)' : audioTracks.length ? (settings.systemAudio && screen.getAudioTracks().includes(audioTracks[0]) ? 'System audio' : 'Microphone') : 'No audio', dispose };
  } catch (error) { await dispose(); throw error; }
}
