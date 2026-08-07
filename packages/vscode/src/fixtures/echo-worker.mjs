// SPDX-License-Identifier: MIT
// Test fixture worker for PlantUmlRenderService — no engine. Echoes a canned
// result, reports a failure, throws, or loops forever, so the service's
// success / failure / worker-error / timeout+terminate paths are exercised
// deterministically and fast.
import { parentPort } from 'node:worker_threads';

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
  parentPort.postMessage({
    ok: true,
    svg: `<svg data-theme="${req.theme ?? 'none'}"></svg>`,
  });
});
