import { build } from 'esbuild';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
export async function buildRecorder() {
  const result = await build({ entryPoints: [new URL('src/main.ts', root).pathname.replace(/^\/([A-Za-z]:)/, '$1')], bundle: true, write: false,
    format: 'iife', platform: 'browser', target: 'chrome120', minify: true, legalComments: 'inline', metafile: true });
  const js = result.outputFiles[0].text;
  const notices = `Local Screen Recorder Lite\nFork of Captura Web, MathewSachin and contributors.\nUpstream SHA: 83e5012edb8e116dde5e496700aa72e5e11e0e11\nMediabunny 1.53.1, Copyright (c) 2026-present, Vanilagy and contributors.\nBoth projects use MPL-2.0. Modified source and build instructions accompany this HTML in the source distribution; see README.md and THIRD_PARTY_NOTICES.md. When redistributing this executable, make the matching covered source available to recipients.\n\n${await read('LICENSE')}`;
  const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const html = (await read('index.html')).replace('{{STYLE}}', await read('src/styles.css')).replace('{{NOTICES}}', escape(notices)).replace('{{SCRIPT}}', js.replace(/<\/script/gi, '<\\/script'));
  await mkdir(new URL('dist/', root), { recursive: true });
  await writeFile(new URL('dist/Recorder.html', root), html);
  await copyFile(new URL('LICENSE', root), new URL('dist/LICENSE', root));
  await writeFile(new URL('dist/build-meta.json', root), JSON.stringify({ mediabunny: '1.53.1', upstream: '83e5012edb8e116dde5e496700aa72e5e11e0e11', bytes: Buffer.byteLength(html), inputs: Object.keys(result.metafile.inputs) }, null, 2));
  console.log(`Built dist/Recorder.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB, inline JS/CSS).`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await buildRecorder();
