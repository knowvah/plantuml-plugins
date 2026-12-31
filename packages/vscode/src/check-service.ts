// SPDX-License-Identifier: MIT
/**
 * Checks files in one worker thread that stays alive, because the first check in
 * a thread has to read and compile the grammar. Checks wait for each other. The
 * thread is ended when a running check is replaced or takes too long, and the
 * next check gets a new one. No `vscode` dependency.
 */
import { Worker } from 'node:worker_threads';
import {
  ENDED,
  ask,
  type CheckRequest,
  type CheckResponse,
} from './worker-request.js';

const TIMEOUT_MS = 10_000;

export class CheckService {
  private thread: Worker | undefined;
  /** Settles when the thread is free. */
  private free: Promise<unknown> = Promise.resolve();
  private disposed = false;

  /** @param workerPath - the bundled render worker (`dist/render-worker.js`). */
  constructor(
    private readonly workerPath: string | URL,
    private readonly timeoutMs = TIMEOUT_MS,
  ) {}

  /** Never rejects. When `signal` aborts, the answer is a failure that is not worth showing. */
  check(request: CheckRequest, signal?: AbortSignal): Promise<CheckResponse> {
    const answer = this.free.then(() => this.checkNow(request, signal));
    this.free = answer;
    return answer;
  }

  dispose(): void {
    this.disposed = true;
    void this.thread?.terminate();
  }

  private startThread(): Worker {
    const thread = new Worker(this.workerPath);
    // It may also fail between two checks. Then no check is there to report it.
    thread.on('error', () => this.forget(thread));
    thread.on('exit', () => this.forget(thread));
    return thread;
  }

  private forget(thread: Worker): void {
    if (this.thread === thread) this.thread = undefined;
  }

  private async checkNow(request: CheckRequest, signal?: AbortSignal): Promise<CheckResponse> {
    if (this.disposed || signal?.aborted) return ENDED;
    const thread = (this.thread ??= this.startThread());
    const answer = await ask<CheckResponse>(
      thread,
      { kind: 'check', ...request },
      { timeoutMs: this.timeoutMs, signal },
    );
    if (!answer.ok) {
      // It was ended, or is in an unknown state.
      void thread.terminate();
      this.forget(thread);
    }
    return answer;
  }
}
