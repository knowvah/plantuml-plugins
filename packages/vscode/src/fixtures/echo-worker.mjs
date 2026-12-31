// SPDX-License-Identifier: MIT
// Test fixture worker for PlantUmlRenderService — no engine. Echoes a canned
// result, reports a failure, throws, or loops forever, so the service's
// success / failure / worker-error / timeout+terminate paths are exercised
// deterministically and fast.
import { parentPort, threadId } from 'node:worker_threads';

parentPort.on('message', (req) => {
  if (req.source === 'HANG') {
    // Non-terminating: the service must terminate this thread on timeout.
    for (;;) {
      /* spin */
    }
  }
  if (req.source === 'THROW') {
    throw new Error('worker exploded');
  }
  if (req.source === 'FAIL') {
    parentPort.postMessage({ ok: false, message: 'bad diagram' });
    return;
  }
  if (req.kind === 'check') {
    const message = `${req.source} in ${req.basePath}`;
    parentPort.postMessage({ ok: true, problems: [{ line: threadId, message }] });
    return;
  }
  if (req.kind === 'xdot') {
    const xdot = `${req.source}, page ${req.page}`;
    parentPort.postMessage({ ok: true, result: { kind: 'graph', xdot, nodes: 0, edges: 0 } });
    return;
  }
  parentPort.postMessage({
    ok: true,
    svg: `<svg data-theme="${req.theme ?? 'none'}"></svg>`,
  });
});
