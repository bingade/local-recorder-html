# Third party notices

This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. See LICENSE.

Captura Web Recorder, MathewSachin and contributors:
https://github.com/MathewSachin/MathewSachin.GitHub.io
Upstream commit: 83e5012edb8e116dde5e496700aa72e5e11e0e11. License: MPL-2.0, retained verbatim in LICENSE.

src/capture.ts and src/recorder.ts adapt the screen/mic acquisition, Web Audio routing and Output/StreamTarget lifecycle patterns from upstream src/scripts/tools/captura/{recorder-api,recorder-core,audio-mixer,storage}.ts. UI and lifecycle are rewritten for the Lite scope. Website shell, webcam, canvas compositor, metering, silent audio, editor and unrelated tools were removed from the working tree and runtime graph; original source remains available in the upstream repository at the pinned commit above.

Mediabunny 1.53.1, Copyright (c) 2026-present, Vanilagy and contributors:
https://github.com/Vanilagy/mediabunny
License: MPL-2.0. See licenses/mediabunny-MPL-2.0.txt. It has no runtime dependencies. Its bundled legal comments remain inline in Recorder.html. Source is included in the npm package; exact source is pinned by package-lock.json integrity and version.

Matching core source is included in `vendor/mediabunny-1.53.1-source.zip`: unmodified `src`, `shared`, `scripts`, package metadata/lockfile, tsconfig, LICENSE and README from repository commit `9acc97da7ae4038e4c57e8d43dc38955f99a376a`. Demo media, docs, tests and optional extension packages are omitted. Core source ZIP SHA-256: `89ea4208ac5c2380af4193c267492d66ebee8780063c54ca185e38e8da220051`. Original GitHub archive SHA-256: `0e86b00c30de9717b8ec23b935ba95a24f3a31f29b16d82d0432c6c09b2e35a3`. Core shared TypeScript is included because the npm package does not ship all of it. Rebuilding the Lite app uses the exact published npm artifact pinned in package-lock.json; the source ZIP is for inspection/modification and attribution. Rebuilding the entire upstream library, including optional extensions, requires the complete upstream repository at the listed commit.

Development tools are not embedded in the recorder: esbuild (MIT), TypeScript (Apache-2.0), and @types/wicg-file-system-access (MIT). See their node_modules package licenses after npm ci; the lockfile pins the development dependency graph.

When distributing Recorder.html, provide recipients with the matching covered source, these notices, MPL-2.0 and instructions to rebuild. A source ZIP prepared by npm run package includes the Lite source and the pinned Mediabunny source/license. Do not distribute an executable alone without a reasonable way to obtain the corresponding covered source. No part of the fork is relicensed MIT.
