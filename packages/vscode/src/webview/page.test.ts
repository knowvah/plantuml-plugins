import type { ExplorerOptions, OpenOptions, OpenResult } from '@knowvah/dot-explorer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromWebview } from '../explorer-protocol.js';
import { startPage } from './page.js';

const READY: OpenResult = { status: 'ready', nodes: 3, edges: 2 };

interface Opened {
  text: string;
  layout: NonNullable<OpenOptions['layout']>;
  finish(result: OpenResult): void;
  crash(error: Error): void;
}

/** The parts of the page's elements that `startPage` uses. */
class FakeReload extends EventTarget {
  click(): void {
    this.dispatchEvent(new Event('click'));
  }
}
const body = {};
const graph = { focus: () => void (page.activeElement = graph) };
const page = { hasFocus: () => page.focused, focused: false, activeElement: body as object, body };

let sent: FromWebview[];
let opened: Opened[];
let explorers: ExplorerOptions[];
let bar: { hidden: boolean };
let notice: { textContent: string };
let reload: FakeReload;
let receive: ReturnType<typeof startPage>;
let windowEvents: EventTarget;

const createExplorer = (_container: unknown, options: ExplorerOptions) => {
  explorers.push(options);
  return {
    open: (bytes: ArrayBuffer, { layout }: { layout: Opened['layout'] }) =>
      new Promise<OpenResult>((finish, crash) =>
        opened.push({ text: new TextDecoder().decode(bytes), layout, finish, crash })),
    cancel: () => {},
    dispose: () => {},
  };
};

beforeEach(() => {
  [sent, opened, explorers] = [[], [], []];
  [bar, notice, reload] = [{ hidden: true }, { textContent: '' }, new FakeReload()];
  Object.assign(page, { focused: false, activeElement: body });
  windowEvents = new EventTarget();
  vi.stubGlobal('document', page);
  vi.stubGlobal('addEventListener', windowEvents.addEventListener.bind(windowEvents));
  const parts = {
    stage: { querySelector: () => graph },
    bar,
    notice,
    reload,
    post: (message: FromWebview) => sent.push(message),
    createWorker: () => {
      throw new Error('No worker in this test');
    },
    createExplorer,
  };
  receive = startPage(parts as unknown as Parameters<typeof startPage>[0]);
});
afterEach(() => void vi.unstubAllGlobals());

const settle = () => new Promise((resolve) => setTimeout(resolve));
/** Opens the diagram and starts its layout, as the explorer does for a graph without positions. */
const start = () => {
  receive({ type: 'open' });
  const controller = new AbortController();
  const result = (opened.at(-1) as Opened).layout(controller.signal);
  return { controller, result };
};

describe('startPage', () => {
  it('says it is ready', () => {
    expect(sent).toEqual([{ type: 'ready' }]);
  });

  it('opens a graph without positions, asks for the diagram, and reports the result', async () => {
    const { controller, result } = start();
    expect(opened[0].text).toBe('digraph { a }');
    expect(sent.slice(1)).toEqual([{ type: 'lay-out', layout: 1 }]);
    const bytes = new ArrayBuffer(2);
    receive({ type: 'laid-out', layout: 1, bytes });
    expect(await result).toBe(bytes);
    opened[0].finish(READY);
    await settle();
    expect(sent.slice(2)).toEqual([{ type: 'result', result: READY }]);
    controller.abort();
    expect(sent).toHaveLength(3);
  });

  it('starts the controls where the host says, and reports where they go', () => {
    receive({ type: 'open', controlsCorner: 'top-right' });
    receive({ type: 'open', controlsCorner: 'top-left' });
    expect(explorers.map(({ controlsCorner }) => controlsCorner)).toEqual(['top-right']);
    explorers[0].onControlsMoved?.('bottom-left');
    expect(sent.at(-1)).toEqual({ type: 'controls-moved', corner: 'bottom-left' });
  });

  it('passes on why there is no diagram, and leaves that out of the report', async () => {
    const { result } = start();
    receive({ type: 'layout-failed', layout: 1, message: 'Line 3: secret' });
    await expect(result).rejects.toThrow('Line 3: secret');
    opened[0].finish({ status: 'error', message: 'Line 3: secret' });
    await settle();
    expect(sent.at(-1)).toEqual({ type: 'result', result: { status: 'error' } });
  });

  it('cancels at the host, whose late answer is ignored', () => {
    const { controller } = start();
    controller.abort();
    expect(sent.slice(2)).toEqual([{ type: 'cancel-layout', layout: 1 }]);
    receive({ type: 'laid-out', layout: 1, bytes: new ArrayBuffer(2) });
    receive({ type: 'layout-failed', layout: 1, message: 'late' });
    expect(sent).toHaveLength(3);
  });

  it('offers Reload after Cancel, but not when a newer open replaced it', async () => {
    start();
    receive({ type: 'open' });
    opened[0].finish({ status: 'cancelled' });
    await settle();
    expect(bar.hidden).toBe(true);
    opened[1].finish({ status: 'cancelled' });
    await settle();
    expect(bar.hidden).toBe(false);
    expect(notice.textContent).toBe('Layout cancelled');
  });

  it('shows the bar for a change, and opens nothing', () => {
    receive({ type: 'changed' });
    expect(bar.hidden).toBe(false);
    expect(notice.textContent).toBe('File changed');
    expect(opened).toEqual([]);
    expect(sent).toEqual([{ type: 'ready' }]);
  });

  it('asks for the diagram on Reload, and hides the bar once it comes', () => {
    receive({ type: 'changed' });
    reload.click();
    expect(sent.slice(1)).toEqual([{ type: 'reload' }]);
    receive({ type: 'open' });
    expect(bar.hidden).toBe(true);
  });

  it('keeps the bar for a change made during the layout', async () => {
    start();
    receive({ type: 'changed' });
    opened[0].finish(READY);
    await settle();
    expect(bar.hidden).toBe(false);
  });

  it('reports failures after opening, and an open that throws', async () => {
    receive({ type: 'open' });
    explorers[0].onError?.(new Error('WebGL context lost'));
    opened[0].crash(new Error('Out of memory'));
    await settle();
    expect(sent.slice(1)).toEqual([
      { type: 'failed', message: 'WebGL context lost' },
      { type: 'failed', message: 'Out of memory' },
    ]);
  });
});

describe('the focus', () => {
  const openDiagram = async () => {
    receive({ type: 'open' });
    opened[0].finish(READY);
    await settle();
  };

  it('goes to the graph once it is open', async () => {
    page.focused = true;
    await openDiagram();
    expect(page.activeElement).toBe(graph);
  });

  it('is never taken from another part of VS Code, but follows when the panel gets it', async () => {
    await openDiagram();
    expect(page.activeElement).toBe(body);
    page.focused = true;
    windowEvents.dispatchEvent(new Event('focus'));
    expect(page.activeElement).toBe(graph);
  });

  it('stays where the user put it', async () => {
    const search = {};
    Object.assign(page, { focused: true, activeElement: search });
    await openDiagram();
    expect(page.activeElement).toBe(search);
  });
});
