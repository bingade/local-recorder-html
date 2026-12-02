// SPDX-License-Identifier: MPL-2.0
import { Input, BlobSource, MP4, WEBM, Output, Mp4OutputFormat, WebMOutputFormat, StreamTarget,
  EncodedPacketSink, EncodedVideoPacketSource, EncodedAudioPacketSource,
  type EncodedPacket, type InputTrack } from 'mediabunny';
import { openDisk } from './file.ts';
import { CODECS, type Codec } from './settings.ts';

type PacketPump = {
  iterator: AsyncIterator<EncodedPacket>; head?: EncodedPacket;
  send(packet: EncodedPacket): Promise<void>; close(): void;
};
async function packetPump(track: InputTrack, send: PacketPump['send'], close: () => void): Promise<PacketPump> {
  const iterator = new EncodedPacketSink(track).packets();
  const first = await iterator.next();
  return { iterator, head: first.done ? undefined : first.value, send, close };
}

// Read the just-saved File lazily from disk. Only encoded packets are copied; no second encode or whole-file RAM buffer.
export async function trimRecordingEnd(handle: FileSystemFileHandle, codec: Codec, seconds: number,
  onBytes: (bytes: number) => void) {
  let input: Input | undefined;
  let disk: Awaited<ReturnType<typeof openDisk>> | undefined;
  let output: Output | undefined;
  const pumps: PacketPump[] = [];
  try {
    const original = await handle.getFile();
    input = new Input({ source: new BlobSource(original, { maxCacheSize: 8 * 1024 * 1024 }), formats: [MP4, WEBM] });
    const duration = await input.computeDuration();
    const end = duration - seconds;
    if (end <= 0) throw new Error('Trim end must be shorter than the recorded video.');
    const videoTrack = await input.getPrimaryVideoTrack();
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!videoTrack?.codec || (await input.getTracks()).length !== (audioTrack ? 2 : 1)) {
      throw new Error('The recorded audio/video tracks could not all be preserved.');
    }
    // Realtime capture should not have B-frame reordering. Never discard a reference needed by a kept frame.
    let previous = -Infinity;
    for await (const packet of new EncodedPacketSink(videoTrack).packets(undefined, undefined, { metadataOnly: true })) {
      if (packet.timestamp < previous - 0.000001) throw new Error('This encoder produced reordered frames; end trimming cannot safely copy them.');
      previous = packet.timestamp;
    }
    disk = await openDisk(handle, onBytes, original);
    output = new Output({
      format: CODECS[codec].extension === 'mp4' ? new Mp4OutputFormat({ fastStart: 'fragmented', minimumFragmentDuration: 2 }) : new WebMOutputFormat(),
      target: new StreamTarget(disk.stream, { chunked: true, chunkSize: 1_048_576 }),
    });
    const video = new EncodedVideoPacketSource(videoTrack.codec);
    const videoConfig = (await videoTrack.getDecoderConfig()) ?? undefined;
    output.addVideoTrack(video, { decoderConfig: videoConfig });
    let videoPackets = 0;
    pumps.push(await packetPump(videoTrack, async packet => { await video.add(packet, { decoderConfig: videoConfig }); videoPackets++; }, () => video.close()));
    if (audioTrack) {
      if (!audioTrack.codec) throw new Error('Audio codec is unavailable.');
      const audio = new EncodedAudioPacketSource(audioTrack.codec);
      const audioConfig = (await audioTrack.getDecoderConfig()) ?? undefined;
      output.addAudioTrack(audio, { decoderConfig: audioConfig });
      pumps.push(await packetPump(audioTrack, packet => audio.add(packet, { decoderConfig: audioConfig }), () => audio.close()));
    }
    await output.start();
    // Keep only one lookahead packet per track and interleave writes to honor muxer backpressure.
    while (pumps.some(pump => pump.head)) {
      const pump = pumps.filter(pump => pump.head).sort((a, b) => a.head!.timestamp - b.head!.timestamp)[0];
      const packet = pump.head!;
      if (packet.timestamp >= end) { pump.head = undefined; pump.close(); continue; }
      if (packet.timestamp < 0) throw new Error('Negative packet timestamps cannot be copied safely.');
      const next = await pump.iterator.next();
      pump.head = next.done ? undefined : next.value;
      const length = packet.duration || (pump.head ? Math.max(0, pump.head.timestamp - packet.timestamp) : 0);
      // Clip the final packet's presentation duration as well as its timestamp; essential for long VFR gaps.
      await pump.send(packet.clone({ duration: Math.min(length, end - packet.timestamp) }));
      if (!pump.head) pump.close();
    }
    if (!videoPackets) throw new Error('Trim end would remove every video frame. Use a smaller value.');
    await output.finalize();
    // Release every reader of the original before replacing the native file at close.
    input.dispose(); input = undefined;
    await disk.commit();
    return { duration: end, removed: seconds };
  } catch (cause) {
    try { await output?.cancel(); } catch { /* Keep the original failure. */ }
    try { await disk?.abort(); } catch { /* Preserve the saved original and report the failure. */ }
    const error = new Error(`The full original recording was saved, but Trim end failed: ${cause instanceof Error ? cause.message : String(cause)} The file has not been confirmed as trimmed.`, { cause });
    error.name = 'TrimError';
    throw error;
  } finally {
    await Promise.all(pumps.map(pump => pump.iterator.return?.())).catch(() => {});
    input?.dispose();
  }
}
