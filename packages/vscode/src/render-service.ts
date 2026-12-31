// SPDX-License-Identifier: MIT
/**
 * Terminable PlantUML rendering. Each `render` runs in a fresh worker thread
 * with a timeout; a diagram that fails to terminate is killed via
 * `worker.terminate()` and reported as a timeout instead of hanging the
 * extension host (D9).
 *
 * No `vscode` dependency — the worker path is injected — so it is unit-testable
 * against a fixture worker.
 */
import { Worker } from 'node:worker_threads';
import {
  ENDED,
  ask,
  type AskOptions,
  type Failure,
  type RenderRequest,
  type RenderResponse,
  type WorkerRequest,
  type XdotRequest,
  type XdotResponse,
} from './worker-request.js';

/** Some valid diagrams take minutes to lay out, and the user can cancel. */
export const XDOT_LIMIT_HOURS = 2;
const HOUR_MS = 3_600_000;

export class PlantUmlRenderService {
  private readonly active = new Set<Worker>();

  /**
   * @param workerPath - the bundled render worker (`dist/render-worker.js`).
   * @param timeout - the per-render timeout in ms, or a getter read at each
   *   render so a live configuration change takes effect without a reload.
   */
  constructor(
    private readonly workerPath: string | URL,
    private readonly timeout: number | (() => number) = 60_000,
  ) {}

  /**
   * Render a request. Never rejects, and never hangs longer than the configured
   * timeout — a preview with nothing in it is the one outcome this must not
   * produce. When `signal` aborts, the thread ends and the answer is a failure
   * that is not worth showing.
   */
  render(req: RenderRequest, signal?: AbortSignal): Promise<RenderResponse> {
    return this.askOnce<RenderResponse>(
      { kind: 'render', ...req },
      { timeoutMs: this.timeoutMs(), signal },
    );
  }

  /** One page of a diagram for the explorer. Like `render`, but with a limit of its own. */
  xdot(req: XdotRequest, signal?: AbortSignal): Promise<XdotResponse> {
    return this.askOnce<XdotResponse>(
      { kind: 'xdot', ...req },
      { timeoutMs: XDOT_LIMIT_HOURS * HOUR_MS, signal },
    );
  }

  /** Has a new thread answer `request`, and ends the thread. */
  private async askOnce<T>(request: WorkerRequest, options: AskOptions): Promise<T | Failure> {
    if (options.signal?.aborted) return ENDED;
    const worker = new Worker(this.workerPath);
    this.active.add(worker);
    const answer = await ask<T>(worker, request, options);
    this.active.delete(worker);
    void worker.terminate();
    return answer;
  }

  private timeoutMs(): number {
    return typeof this.timeout === 'function' ? this.timeout() : this.timeout;
  }

  /** Terminate any in-flight workers. Call on extension deactivate. */
  disposeAll(): void {
    for (const worker of this.active) void worker.terminate();
  }
}
