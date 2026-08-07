// SPDX-License-Identifier: MIT
/**
 * Worker-thread entry: render one PlantUML source and post back the result.
 *
 * Runs on a separate thread so a non-terminating diagram can be killed by the
 * host via `worker.terminate()` (D9). A synchronous render loop on the main
 * thread could not be interrupted, and would freeze the editor.
 *
 * Bundled to `dist/render-worker.js` by esbuild.
 */
import { parentPort } from 'node:worker_threads';
import { renderDiagram } from '@knowvah/plantuml-core/browser';
import type { RenderRequest, RenderResponse } from './render-service.js';

/**
 * The sync renderer is used rather than the async build-time one: this thread
 * exists to be killable, and `renderDiagram` never throws — it returns
 * error-panel HTML for a bad diagram, which is exactly what the preview shows.
 */
parentPort?.on('message', (req: RenderRequest) => {
  const response: RenderResponse = {
    ok: true,
    svg: renderDiagram(req.source, { theme: req.theme ?? 'default' }),
  };
  parentPort?.postMessage(response);
});
