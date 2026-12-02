import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { buildRecorder } from './build.mjs';
await buildRecorder();
createServer(async (request, response) => {
  if (!['/', '/Recorder.html'].includes(request.url)) { response.writeHead(404).end(); return; }
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(await readFile(new URL('../dist/Recorder.html', import.meta.url)));
}).listen(4173, '127.0.0.1', () => console.log('Recorder: http://127.0.0.1:4173 (restart after source edits)'));
