// SPDX-License-Identifier: MIT
/**
 * Runs work for documents so that only the newest counts: work waits until
 * typing pauses, and new work ends the work before it. No `vscode` dependency.
 */

/** How long after the last edit a document's work starts. */
export const EDIT_DELAY_MS = 200;

/** Work for one document. When `signal` aborts, newer work has replaced it. */
export type Work = (signal: AbortSignal) => unknown;

export class NewestWins {
  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly running = new Map<string, AbortController>();

  constructor(private readonly delayMs = EDIT_DELAY_MS) {}

  /** Starts `work` now, and ends what waits or runs under `key`. */
  start(key: string, work: Work): void {
    this.cancel(key);
    const controller = new AbortController();
    this.running.set(key, controller);
    work(controller.signal);
  }

  /** Starts `work` once `key` has been quiet for the delay. Until then, running work goes on. */
  startSoon(key: string, work: Work): void {
    clearTimeout(this.waiting.get(key));
    this.waiting.set(key, setTimeout(() => this.start(key, work), this.delayMs));
  }

  /** Drops the work that waits under `key`, and ends the work that runs. */
  cancel(key: string): void {
    clearTimeout(this.waiting.get(key));
    this.waiting.delete(key);
    this.running.get(key)?.abort();
    this.running.delete(key);
  }

  dispose(): void {
    for (const key of new Set([...this.waiting.keys(), ...this.running.keys()])) this.cancel(key);
  }
}
