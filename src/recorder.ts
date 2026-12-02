// SPDX-License-Identifier: MPL-2.0
// Adapted from Captura Web recorder-core.ts, MathewSachin and contributors. Canvas compositor removed.
import { Output, Mp4OutputFormat, WebMOutputFormat, StreamTarget, MediaStreamVideoTrackSource, MediaStreamAudioTrackSource } from 'mediabunny';
import { capture, type Capture } from './capture.ts';
import { videoConfig, audioConfig, probe } from './codecs.ts';
import { openDisk } from './file.ts';
import { CODECS, outputSize, type Settings } from './settings.ts';
import type { Session } from './lifecycle.ts';
import { waitForStart } from './timing.ts';
import { trimRecordingEnd } from './trim.ts';
export type RecordingInfo = { width: number; height: number; audio: string; frames: number; bytes: number;
  mediaSeconds?: number; trimmedSeconds?: number; encoderConfig?: VideoEncoderConfig };
export async function prepareRecording(settings: Settings, handle: FileSystemFileHandle, signal: AbortSignal,
  onEnded: (error?: Error) => void, info: RecordingInfo, onCountdown: (remaining: number) => void = () => {}): Promise<Session> {
  let media: Capture | undefined;
  let disk: Awaited<ReturnType<typeof openDisk>> | undefined;
  let output: Output | undefined;
  let video: MediaStreamVideoTrackSource | undefined;
  let audio: MediaStreamAudioTrackSource | undefined;
  let failure: unknown;
  const check = () => { signal.throwIfAborted(); if (failure) throw failure; };
  const cancel = async () => {
    try { await output?.cancel(); } finally { await disk?.abort(); }
  };
  const dispose = async () => { await media?.dispose(); };
  try {
    media = await capture(settings, signal, onEnded); check();
    const actual = media.video.getSettings();
    const size = outputSize(actual.width || 0, actual.height || 0, settings.resolution);
    const reason = await probe(settings, size.width, size.height, media.audio); check();
    if (reason) throw new Error(reason);
    if (!handle.name.toLowerCase().endsWith(`.${CODECS[settings.codec].extension}`)) throw new Error('Codec/container changed. Choose the output file again.');
    disk = await openDisk(handle, bytes => { info.bytes = bytes; }); check();
    output = new Output({
      // Fragmented MP4 releases media bytes per fragment. Muxer metadata still needs a long-recording benchmark.
      format: CODECS[settings.codec].extension === 'mp4' ? new Mp4OutputFormat({ fastStart: 'fragmented', minimumFragmentDuration: 2 }) : new WebMOutputFormat(),
      target: new StreamTarget(disk.stream, { chunked: true, chunkSize: 1_048_576 }),
    });
    const resize = size.width !== actual.width || size.height !== actual.height;
    video = new MediaStreamVideoTrackSource(media.video, {
      ...videoConfig(settings), sizeChangeBehavior: resize ? 'contain' : 'deny',
      ...(resize ? { transform: { width: size.width, height: size.height, fit: 'contain' as const } } : {}),
      onEncodedPacket: packet => { info.frames++; info.mediaSeconds = Math.max(info.mediaSeconds || 0, packet.timestamp + packet.duration); },
      onEncoderConfig: config => { info.encoderConfig = config; },
    }, { frameRate: null, timestampBase: 'synced-zero' });
    const onError = (error: unknown) => { failure ??= error; onEnded(error instanceof Error ? error : new Error(String(error))); };
    void video.errorPromise.catch(onError);
    output.addVideoTrack(video); // No CFR metadata snapping or duplicated frames.
    if (media.audio) {
      audio = new MediaStreamAudioTrackSource(media.audio, { ...audioConfig(settings.codec),
        onEncodedPacket: packet => { info.mediaSeconds = Math.max(info.mediaSeconds || 0, packet.timestamp + packet.duration); },
      }, { timestampBase: 'synced-zero' });
      void audio.errorPromise.catch(onError);
      output.addAudioTrack(audio);
    }
    Object.assign(info, size, { audio: media.audioLabel });
    await waitForStart(settings.startDelay, signal, onCountdown); check();
    await output.start(); check();
    // Track-source encoder initialization occurs asynchronously on the first real sample.
    return {
      async finish() {
        check(); video?.close(); audio?.close();
        await output!.finalize(); check();
        if (!info.frames) throw new Error('No video frames were encoded. The file was not committed.');
        if (settings.trimEnd && settings.trimEnd >= (info.mediaSeconds || 0)) {
          throw new Error('Trim end is as long as the recording. No new video was saved. Use a smaller Trim end value.');
        }
        await disk!.commit();
        if (settings.trimEnd) {
          await dispose();
          const result = await trimRecordingEnd(handle, settings.codec, settings.trimEnd, bytes => { info.bytes = bytes; });
          info.trimmedSeconds = result.removed;
        }
      }, cancel, dispose,
    };
  } catch (error) {
    try { await cancel(); } finally { await dispose(); }
    throw error;
  }
}
