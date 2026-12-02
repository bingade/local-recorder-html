import { spawnSync } from 'node:child_process';
import { mkdir, copyFile, access } from 'node:fs/promises';
import { buildRecorder } from './build.mjs';
await buildRecorder();
await access('vendor/mediabunny-1.53.1-source.zip');
await mkdir('release', { recursive: true });
await copyFile('dist/Recorder.html', 'release/Recorder.html');
const files = ['src', 'scripts/build.mjs', 'scripts/dev.mjs', 'scripts/package.mjs', 'vendor', 'licenses',
  'dist/Recorder.html', 'dist/LICENSE', 'index.html', 'package.json', 'package-lock.json',
  'tsconfig.json', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'README.md', '.gitignore', '.gitattributes'];
const result = spawnSync('tar', ['-a', '-c', '-f', 'release/Local-Screen-Recorder-Lite-source.zip', ...files], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status) process.exit(result.status);
console.log('Packaged release/Recorder.html and release/Local-Screen-Recorder-Lite-source.zip (matching Lite + Mediabunny source).');
