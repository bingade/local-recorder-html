// SPDX-License-Identifier: MPL-2.0
export function waitForStart(seconds: number, signal: AbortSignal, onTick: (remaining: number) => void) {
  signal.throwIfAborted();
  if (!seconds) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const deadline = performance.now() + seconds * 1000;
    let timer: ReturnType<typeof setTimeout>;
    const cleanup = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); };
    const abort = () => { cleanup(); reject(signal.reason); };
    const tick = () => {
      const remaining = Math.max(0, (deadline - performance.now()) / 1000);
      onTick(Math.ceil(remaining));
      if (!remaining) { cleanup(); resolve(); }
      else timer = setTimeout(tick, Math.min(250, remaining * 1000));
    };
    signal.addEventListener('abort', abort, { once: true });
    tick();
  });
}
