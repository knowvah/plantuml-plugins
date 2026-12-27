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
import type { ThemeName } from '@knowvah/plantuml-core';

/** What the host posts to the worker. */
export interface RenderRequest {
  source: string;
  theme?: ThemeName;
  /** The folder relative `!include`s resolve against. Unset for unsaved files. */
  basePath?: string;
}

/** What the worker posts back. */
export type RenderResponse =
  | { ok: true; svg: string }
  | { ok: false; message: string };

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
   * produce.
   */
  render(req: RenderRequest): Promise<RenderResponse> {
    const worker = new Worker(this.workerPath);
    this.active.add(worker);
    const timeoutMs = this.timeoutMs();

    return new Promise<RenderResponse>((resolve) => {
      let settled = false;
      const finish = (result: RenderResponse): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.terminate(worker);
        resolve(result);
      };
      const timer = setTimeout(
        () =>
          finish({
            ok: false,
            message: `Rendering exceeded the ${timeoutMs} ms timeout and was aborted.`,
          }),
        timeoutMs,
      );
      worker.once('message', (r: RenderResponse) => finish(r));
      worker.once('error', (e: Error) => finish({ ok: false, message: e.message }));
      worker.postMessage(req);
    });
  }

  private timeoutMs(): number {
    return typeof this.timeout === 'function' ? this.timeout() : this.timeout;
  }

  /** Terminate any in-flight workers. Call on extension deactivate. */
  disposeAll(): void {
    for (const worker of this.active) void worker.terminate();
    this.active.clear();
  }

  private terminate(worker: Worker): void {
    this.active.delete(worker);
    void worker.terminate();
  }
}
