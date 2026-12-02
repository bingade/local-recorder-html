// SPDX-License-Identifier: MPL-2.0
import { canEncodeVideo, canEncodeAudio, Quality } from 'mediabunny';
import { CODECS, type Settings, type Codec } from './settings.ts';
export function videoConfig(settings: Settings) {
  return { codec: settings.codec, quality: new Quality({ bitrate: settings.mbps * 1_000_000, bitrateMode: 'variable' }),
    hardwareAcceleration: settings.acceleration, keyFrameInterval: 2, latencyMode: 'realtime' as const };
}
export function audioConfig(codec: Codec) {
  return { codec: CODECS[codec].audio, quality: new Quality({ bitrate: 96_000, bitrateMode: 'variable' }),
    transform: { numberOfChannels: 2, sampleRate: 48_000 } };
}
export async function probe(settings: Settings, width: number, height: number, audio?: MediaStreamTrack) {
  const video = await canEncodeVideo(settings.codec, { ...videoConfig(settings), width, height });
  if (!video) return 'Video config is unsupported at this size and encoder preference. Choose another codec, resolution or preference, then retry.';
  if (audio) {
    if (!await canEncodeAudio(CODECS[settings.codec].audio, { ...audioConfig(settings.codec),
      numberOfChannels: 2, sampleRate: 48_000 })) {
      return `${CODECS[settings.codec].audio.toUpperCase()} audio is unsupported for this source. Choose another codec or disable audio and retry.`;
    }
  }
  return '';
}
export async function codecChoices(settings: Settings) {
  return Promise.all((Object.keys(CODECS) as Codec[]).map(async codec => {
    try {
      const video = await canEncodeVideo(codec, { ...videoConfig({ ...settings, codec }), width: 1280, height: 720 });
      const audio = !(settings.systemAudio || settings.microphone) || await canEncodeAudio(CODECS[codec].audio, {
        ...audioConfig(codec), numberOfChannels: 2, sampleRate: 48_000,
      });
      return { codec, supported: video && audio, reason: !video ? 'video config unsupported' : !audio ? 'audio config unsupported' : '' };
    } catch { return { codec, supported: false, reason: 'capability check failed' }; }
  }));
}
export function environmentProblems() {
  const missing = [];
  if (!isSecureContext) missing.push('a secure context (file://, localhost or HTTPS)');
  if (!navigator.mediaDevices?.getDisplayMedia) missing.push('screen capture');
  if (!('VideoEncoder' in globalThis)) missing.push('WebCodecs VideoEncoder');
  if (!('MediaStreamTrackProcessor' in globalThis)) missing.push('direct MediaStreamTrackProcessor');
  if (typeof window.showSaveFilePicker !== 'function') missing.push('streaming File System Access');
  return missing.length ? `Unavailable: ${missing.join(', ')}. Use current desktop Chrome or Edge. If file:// fails, portable mode is blocked on this browser; localhost/HTTPS is a development fallback.` : '';
}
