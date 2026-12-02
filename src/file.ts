// SPDX-License-Identifier: MPL-2.0
import { CODECS, filename, type Codec } from './settings.ts';
export async function chooseFile(codec: Codec) {
  const extension = CODECS[codec].extension;
  const handle = await window.showSaveFilePicker({
    suggestedName: filename(codec), excludeAcceptAllOption: true,
    types: [{ description: extension === 'mp4' ? 'MP4 video' : 'WebM video', accept: extension === 'mp4' ? { 'video/mp4': ['.mp4'] } : { 'video/webm': ['.webm'] } }],
  });
  if (!handle.name.toLowerCase().endsWith(`.${extension}`)) throw new Error(`Choose a filename ending in .${extension}.`);
  return handle;
}
export async function openDisk(handle: FileSystemFileHandle, onBytes: (bytes: number) => void, ownRecording?: File) {
  const file = await handle.getFile();
  if (ownRecording && (file.size !== ownRecording.size || file.lastModified !== ownRecording.lastModified)) {
    throw new Error('The output file changed before trimming. It was not replaced.');
  }
  if (!ownRecording && file.size && !window.confirm(`Replace existing file “${handle.name}” (${file.size} bytes)? Cancel to choose a new file.`)) {
    throw new DOMException('Existing file was not replaced.', 'AbortError');
  }
  const writable = await handle.createWritable({ keepExistingData: false });
  let bytes = 0;
  // Mediabunny can seek back to container headers. Commit the real file only after successful finalize.
  const stream = new WritableStream<{ type: 'write'; position: number; data: Uint8Array<ArrayBuffer> }>({
    async write(chunk) {
      await writable.write(chunk);
      bytes = Math.max(bytes, chunk.position + chunk.data.byteLength);
      onBytes(bytes);
    },
  });
  let settled = false;
  return { stream,
    async commit() { await writable.close(); settled = true; },
    async abort() { if (!settled) { try { await writable.abort(); } finally { settled = true; } } },
  };
}
export function message(error: unknown) {
  if (error instanceof Error && error.name === 'TrimError') return error.message;
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return `${detail} No save was confirmed. Check file permissions/free disk space, source access and codec/preference; retry explicitly.`;
}
