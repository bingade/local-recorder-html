// SPDX-License-Identifier: MPL-2.0
export const CODECS = {
  avc: { label: 'H.264 / AVC (MP4)', extension: 'mp4', audio: 'aac', description: 'Recommended for AMD VCE/VCN, Intel Quick Sync and NVIDIA NVENC hardware encoders when available. Highest compatibility.' },
  hevc: { label: 'H.265 / HEVC (MP4)', extension: 'mp4', audio: 'aac', description: 'Higher compression efficiency. Hardware and browser support required; playback compatibility varies.' },
  vp8: { label: 'VP8 (WebM)', extension: 'webm', audio: 'opus', description: 'Broad WebM compatibility; may use CPU encoding.' },
  vp9: { label: 'VP9 (WebM)', extension: 'webm', audio: 'opus', description: 'Efficient WebM codec; hardware encoding is device-dependent.' },
  av1: { label: 'AV1 (WebM)', extension: 'webm', audio: 'opus', description: 'Best suited to newer GPUs with AV1 hardware encoding; CPU encoding can be expensive.' },
} as const;
export type Codec = keyof typeof CODECS;
export type Settings = {
  source: 'monitor' | 'window'; systemAudio: boolean; microphone: boolean; micDevice: string;
  codec: Codec; acceleration: 'prefer-hardware' | 'no-preference' | 'prefer-software';
  resolution: 'original' | '720' | '1080' | '1440'; fps: number; mbps: number;
  startDelay: number; trimEnd: number;
};
export const DEFAULTS: Settings = {
  source: 'monitor', systemAudio: false, microphone: false, micDevice: '', codec: 'avc',
  acceleration: 'prefer-hardware', resolution: 'original', fps: 24, mbps: 2, startDelay: 0, trimEnd: 0,
};
export function validateSettings(value: unknown): Settings {
  if (!value || typeof value !== 'object') throw new Error('Invalid settings.');
  const s = value as Settings;
  // Preserve saved v0.1 settings while adding timing options with defaults of zero.
  const startDelay = s.startDelay === undefined ? 0 : s.startDelay;
  const trimEnd = s.trimEnd === undefined ? 0 : s.trimEnd;
  if (![startDelay, trimEnd].every(seconds => typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0 && seconds <= 86_400)) {
    throw new Error('Start delay and Trim end must be between 0 and 86400 seconds. Use 0 to turn them off.');
  }
  if (!['monitor', 'window'].includes(s.source) || typeof s.systemAudio !== 'boolean' || typeof s.microphone !== 'boolean'
      || typeof s.micDevice !== 'string' || !Object.hasOwn(CODECS, s.codec)
      || !['prefer-hardware', 'no-preference', 'prefer-software'].includes(s.acceleration)
      || !['original', '720', '1080', '1440'].includes(s.resolution)
      || ![15, 20, 24, 30, 60].includes(s.fps) || !Number.isFinite(s.mbps) || s.mbps < 0.5 || s.mbps > 20) {
    throw new Error('Choose valid settings: 15–60 FPS and 0.5–20 Mbps.');
  }
  return { source: s.source, systemAudio: s.systemAudio, microphone: s.microphone, micDevice: s.micDevice,
    codec: s.codec, acceleration: s.acceleration, resolution: s.resolution, fps: s.fps, mbps: s.mbps, startDelay, trimEnd };
}
const KEY = 'local-screen-recorder.settings.v1';
export function loadSettings(): Settings {
  try { return validateSettings(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return { ...DEFAULTS }; }
}
export function saveSettings(settings: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(validateSettings(settings))); } catch { /* Storage may be disabled. */ }
}
export function outputSize(width: number, height: number, resolution: Settings['resolution']) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 2 || height < 2) throw new Error('Capture size is unavailable. Select the source again.');
  const limits = { '720': [1280, 720], '1080': [1920, 1080], '1440': [2560, 1440] };
  const limit = resolution === 'original' ? [width, height] : limits[resolution];
  const scale = Math.min(1, limit[0] / width, limit[1] / height);
  return { width: Math.max(2, Math.floor(width * scale / 2) * 2), height: Math.max(2, Math.floor(height * scale / 2) * 2) };
}
export function estimatedMB(mbps: number, seconds: number, audio: boolean) { return (mbps + (audio ? 0.096 : 0)) * seconds / 8; }
export function filename(codec: Codec, date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `Recording_${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}.${CODECS[codec].extension}`;
}
export function elapsed(seconds: number) {
  const n = Math.max(0, Math.floor(seconds));
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(v => String(v).padStart(2, '0')).join(':');
}
