// SPDX-License-Identifier: MIT
/** One explorer panel's exports, of which only the newest matters. */
import type { Export } from './explorer-export.js';
import type { FromWebview, ToWebview } from './explorer-protocol.js';

/** Must never be given text from a file. */
export interface PanelLog {
  info(line: string): void;
  error(line: string): void;
}

export interface PanelLayoutParts {
  /** Exports the panel's diagram as it is now. */
  run(signal: AbortSignal): Promise<Export>;
  post(message: ToWebview): void;
  log: PanelLog;
}

export interface PanelLayout {
  receive(message: Extract<FromWebview, { type: 'lay-out' | 'cancel-layout' }>): void;
  stop(): void;
}

function describe(result: Export, ms: number): string {
  const time = `${(ms / 1000).toFixed(1)} s`;
  if (result.ok) return `exported ${result.nodes} nodes and ${result.edges} edges in ${time}`;
  const line = result.line === undefined ? '' : `, line ${result.line}`;
  return `no graph after ${time}: ${result.problem}${line}`;
}

export function createPanelLayout({ run, post, log }: PanelLayoutParts): PanelLayout {
  let running: { layout: number; controller: AbortController } | undefined;

  const stop = () => {
    running?.controller.abort();
    running = undefined;
  };
  const layOut = async (layout: number): Promise<void> => {
    stop();
    const controller = new AbortController();
    running = { layout, controller };
    const started = performance.now();
    const result = await run(controller.signal);
    if (controller.signal.aborted) return;
    const line = describe(result, performance.now() - started);
    if (result.ok) {
      log.info(line);
      post({ type: 'laid-out', layout, bytes: result.bytes });
    } else {
      log.error(line);
      post({ type: 'layout-failed', layout, message: result.message });
    }
  };

  return {
    receive({ type, layout }) {
      if (type === 'lay-out') void layOut(layout);
      else if (running?.layout === layout) stop();
    },
    stop,
  };
}
