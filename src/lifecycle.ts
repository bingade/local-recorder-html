// SPDX-License-Identifier: MPL-2.0
export type State = 'idle' | 'preparing' | 'recording' | 'saving' | 'saved' | 'error';
export type Session = { finish(): Promise<void>; cancel(): Promise<void>; dispose(): Promise<void> };
export class Lifecycle {
  state: State = 'idle';
  private session?: Session;
  private controller?: AbortController;
  private starting?: Promise<void>;
  private stopping?: Promise<void>;
  private failure?: unknown;
  private notify: (state: State, error?: unknown) => void;
  constructor(notify: (state: State, error?: unknown) => void) { this.notify = notify; }
  private set(state: State, error?: unknown) { this.state = state; this.notify(state, error); }
  get busy() { return ['preparing', 'recording', 'saving'].includes(this.state); }
  start(create: (signal: AbortSignal) => Promise<Session>) {
    if (this.busy) return this.starting ?? Promise.resolve();
    this.failure = undefined;
    this.stopping = undefined;
    this.controller = new AbortController();
    const signal = this.controller.signal;
    this.set('preparing');
    this.starting = (async () => {
      try {
        const session = await create(signal);
        if (signal.aborted) {
          try { await session.cancel(); } finally { await session.dispose(); }
          this.set(this.failure ? 'error' : 'idle', this.failure); return;
        }
        this.session = session;
        this.set('recording');
      } catch (error) {
        const canceled = !this.failure && (signal.aborted || (error instanceof DOMException && error.name === 'AbortError'));
        this.set(canceled ? 'idle' : 'error', this.failure ?? error);
      }
    })();
    return this.starting;
  }
  fail(error: unknown) { this.failure ??= error; return this.stop(); }
  stop(): Promise<void> {
    if (this.stopping) return this.stopping;
    if (this.state === 'preparing') {
      this.controller?.abort();
      return this.starting ?? Promise.resolve();
    }
    if (this.state !== 'recording' || !this.session) return Promise.resolve();
    const session = this.session;
    this.set('saving');
    this.stopping = (async () => {
      let error = this.failure;
      try {
        if (error) await session.cancel(); else await session.finish();
      } catch (caught) {
        error ??= caught;
        try { await session.cancel(); } catch { /* Preserve the original error. */ }
      } finally {
        try { await session.dispose(); } catch (caught) { error ??= caught; }
        this.session = undefined;
      }
      error ??= this.failure;
      this.set(error ? 'error' : 'saved', error);
    })();
    return this.stopping;
  }
}
