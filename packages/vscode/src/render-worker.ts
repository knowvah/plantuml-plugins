// SPDX-License-Identifier: MIT
/**
 * Worker-thread entry: answers one request at a time, by its `kind`.
 *
 * Runs on a separate thread so a non-terminating diagram can be killed by the
 * host via `worker.terminate()` (D9). A synchronous render loop on the main
 * thread could not be interrupted, and would freeze the editor.
 *
 * Bundled to `dist/render-worker.js` by esbuild.
 */
import { parentPort } from 'node:worker_threads';
import { renderPlantUmlHtml } from '@knowvah/plantuml-core';
import { loadElk, renderDiagramXdot, type DiagramXdot } from '@knowvah/plantuml-core/browser';
import { check } from './check.js';
import { renderSource } from './render-source.js';
import type {
  CheckResponse,
  RenderRequest,
  RenderResponse,
  WorkerRequest,
  XdotRequest,
  XdotResponse,
} from './worker-request.js';
import { xdotPage } from './xdot.js';

/**
 * The async renderer comes first, since it alone can fetch. It gives up on the whole file at the first problem. `renderSource` then draws
 * the diagrams that are fine, and explains the others in terms of the editor.
 */
async function render({ source, theme = 'default', basePath }: RenderRequest): Promise<string> {
  try {
    return await renderPlantUmlHtml(source, { theme, basePath, onError: 'throw' });
  } catch {
    return renderSource(source, { theme, basePath, elk: await loadElk() });
  }
}

async function xdot({ source, page, basePath }: XdotRequest): Promise<DiagramXdot> {
  const elk = await loadElk();
  return xdotPage(source, page, basePath, (text, options) =>
    renderDiagramXdot(text, { ...options, elk }),
  );
}

// The host's own time limit applies, so none is set here.
async function answer(
  request: WorkerRequest,
): Promise<RenderResponse | CheckResponse | XdotResponse> {
  switch (request.kind) {
    case 'render':
      return { ok: true, svg: await render(request) };
    case 'check':
      return { ok: true, problems: check(request.source, request.basePath) };
    case 'xdot':
      return { ok: true, result: await xdot(request) };
  }
}

parentPort?.on('message', async (request: WorkerRequest) => {
  parentPort?.postMessage(await answer(request));
});
