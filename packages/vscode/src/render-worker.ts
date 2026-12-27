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
import { renderSource } from './render-source.js';
import type { RenderRequest, RenderResponse } from './render-service.js';

/**
 * The async renderer comes first, since it alone can load the ELK layout engine.
 * It gives up on the whole file at the first problem. `renderSource` then draws
 * the diagrams that are fine, and explains the others in terms of the editor.
 */
async function render({ source, theme = 'default', basePath }: RenderRequest): Promise<string> {
  try {
    return await renderPlantUmlHtml(source, { theme, basePath, onError: 'throw' });
  } catch {
    return renderSource(source, { theme, basePath });
  }
}

// The host's own time limit applies, so none is set here.
parentPort?.on('message', async (req: RenderRequest) => {
  const response: RenderResponse = { ok: true, svg: await render(req) };
  parentPort?.postMessage(response);
});
