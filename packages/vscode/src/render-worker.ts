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
import { renderPlantUmlHtml } from '@knowvah/plantuml-core';
import type { RenderRequest, RenderResponse } from './render-service.js';

/**
 * The async build-time renderer, because it resolves `!include` and draws every
 * `@startuml` block. It never rejects with the default `onError`: a bad diagram
 * comes back as error-panel HTML, which is exactly what the preview shows. Its
 * own `timeout` stays unset, since the host terminates this thread instead.
 */
parentPort?.on('message', async (req: RenderRequest) => {
  const svg = await renderPlantUmlHtml(req.source, {
    theme: req.theme ?? 'default',
    basePath: req.basePath,
  });
  const response: RenderResponse = { ok: true, svg };
  parentPort?.postMessage(response);
});
