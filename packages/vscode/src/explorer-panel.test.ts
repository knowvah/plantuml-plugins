import type { ControlsCorner } from '@knowvah/dot-explorer';
import type * as vscode from 'vscode';
import { beforeEach, describe, expect, it } from 'vitest';
import { createExplorerPanels, type DiagramPlace, type ExplorerPanels } from './explorer-panel.js';
import type { FromWebview, ToWebview } from './explorer-protocol.js';
import type { XdotRequest, XdotResponse } from './worker-request.js';

const uri = (path: string) =>
  ({ path, fsPath: path, scheme: 'file', toString: () => `file://${path}` }) as vscode.Uri;
const FILE = uri('/work/big.puml');
const OTHER = uri('/work/other.puml');
const TWO_DIAGRAMS = '@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml\n';
const GRAPH: XdotResponse = {
  ok: true,
  result: { kind: 'graph', xdot: 'digraph {}', nodes: 3, edges: 2 },
};
const ENDED: XdotResponse = { ok: false, message: 'The request was ended.' };

/** Stands in for VS Code's panel. Like the real one, it throws if its webview is used after closing. */
class FakePanel {
  sent: ToWebview[] = [];
  reveals = 0;
  disposed = false;
  receive: (message: FromWebview) => void = () => {};
  private onDispose = () => {};
  constructor(readonly title: string) {}

  get webview() {
    if (this.disposed) throw new Error('Webview is disposed');
    return {
      postMessage: async (message: ToWebview) => this.sent.push(message) > 0,
      onDidReceiveMessage: (listener: (message: FromWebview) => void) => (this.receive = listener),
    };
  }
  onDidDispose(listener: () => void) {
    this.onDispose = listener;
  }
  reveal() {
    this.reveals++;
  }
  dispose() {
    this.disposed = true;
    this.onDispose();
  }
}

interface Started {
  request: XdotRequest;
  signal: AbortSignal;
  finish(response: XdotResponse): void;
}

let created: FakePanel[];
let logged: string[];
let seen: FromWebview[];
let exports: Started[];
let read: () => Promise<string>;
let corner: ControlsCorner | undefined;
let panels: ExplorerPanels;

beforeEach(() => {
  [created, logged, seen, exports] = [[], [], [], []];
  corner = undefined;
  read = async () => TWO_DIAGRAMS;
  panels = createExplorerPanels({
    createPanel: (title) => {
      const panel = new FakePanel(title);
      created.push(panel);
      return panel as unknown as vscode.WebviewPanel;
    },
    read: () => read(),
    exporter: {
      xdot: (request, signal) =>
        new Promise((finish) => exports.push({ request, signal: signal as AbortSignal, finish })),
    },
    controls: { corner: () => corner, keep: (next) => (corner = next) },
    log: {
      info: (line) => logged.push(`info ${line}`),
      error: (line) => logged.push(`error ${line}`),
    },
    observe: (message) => seen.push(message),
  });
});

const settle = () => new Promise((resolve) => setTimeout(resolve));
const edit = (file: vscode.Uri, changes: unknown[] = [{}]) =>
  panels.changed({
    document: { uri: file },
    contentChanges: changes,
  } as unknown as vscode.TextDocumentChangeEvent);

function openPanel(place: Partial<DiagramPlace> = {}): FakePanel {
  panels.open({ file: FILE, diagram: 0, page: 0, ...place });
  const panel = created.at(-1) as FakePanel;
  panel.receive({ type: 'ready' });
  return panel;
}
async function layOut(panel: FakePanel, layout: number): Promise<Started> {
  panel.receive({ type: 'lay-out', layout });
  await settle();
  return exports.at(-1) as Started;
}

describe('panels', () => {
  it('open once their page is ready, not before', () => {
    panels.open({ file: FILE, diagram: 0, page: 0 });
    expect(created[0].title).toBe('Explore big.puml');
    expect(created[0].sent).toEqual([]);
    created[0].receive({ type: 'ready' });
    expect(created[0].sent).toEqual([{ type: 'open', controlsCorner: undefined }]);
  });

  it('are one for each file, diagram and page', () => {
    openPanel();
    panels.open({ file: FILE, diagram: 0, page: 0 });
    openPanel({ diagram: 1, label: 'second' });
    openPanel({ page: 1, label: 'page 2' });
    openPanel({ file: OTHER });
    expect(created.map(({ title, reveals }) => [title, reveals])).toEqual([
      ['Explore big.puml', 1],
      ['Explore big.puml (second)', 0],
      ['Explore big.puml (page 2)', 0],
      ['Explore other.puml', 0],
    ]);
  });

  it('keep where the user put the controls, for every file', () => {
    openPanel().receive({ type: 'controls-moved', corner: 'top-left' });
    const other = openPanel({ file: OTHER });
    expect(other.sent[0]).toEqual({ type: 'open', controlsCorner: 'top-left' });
  });

  it('are told of edits to their file, and of nothing else', () => {
    const [first, second] = [openPanel(), openPanel({ diagram: 1 })];
    edit(OTHER);
    edit(FILE, []);
    expect(first.sent).toHaveLength(1);
    edit(FILE);
    expect([first, second].map(({ sent }) => sent.at(-1))).toEqual([
      { type: 'changed' },
      { type: 'changed' },
    ]);
  });

  it('ignore everything after they close, and can be opened again', () => {
    const panel = openPanel();
    panel.dispose();
    panel.receive({ type: 'result', result: { status: 'cancelled' } });
    edit(FILE);
    expect(logged).toEqual([]);
    openPanel();
    expect(created).toHaveLength(2);
  });

  it('close when disposed', () => {
    openPanel();
    openPanel({ file: OTHER });
    panels.dispose();
    expect(created.map(({ disposed }) => disposed)).toEqual([true, true]);
  });
});

describe('an export', () => {
  it('sends the diagram of the panel, with its page and folder', async () => {
    const panel = openPanel({ diagram: 1, page: 2 });
    const { request, finish } = await layOut(panel, 1);
    expect(request).toEqual({ source: '@startuml\nC -> D\n@enduml\n', page: 2, basePath: '/work' });
    finish(GRAPH);
    await settle();
    const message = panel.sent[1] as Extract<ToWebview, { type: 'laid-out' }>;
    expect(message).toMatchObject({ type: 'laid-out', layout: 1 });
    expect(new TextDecoder().decode(message.bytes)).toBe('digraph {}');
    expect(logged).toEqual([
      expect.stringMatching(/^info big\.puml: exported 3 nodes and 2 edges in \d+\.\d s$/),
    ]);
  });

  it('takes the current text on Reload, and shows only the newest of two', async () => {
    const panel = openPanel();
    const first = await layOut(panel, 1);
    read = async () => 'new text';
    panel.receive({ type: 'reload' });
    expect(first.signal.aborted).toBe(true);
    const second = await layOut(panel, 2);
    expect(second.request.source).toBe('new text');
    second.finish(GRAPH);
    first.finish(GRAPH);
    await settle();
    expect(panel.sent.map((message) => ('layout' in message ? message.layout : message.type))).toEqual([
      'open',
      'open',
      2,
    ]);
  });

  it('ends when the page cancels it, but not for the number of another', async () => {
    const panel = openPanel();
    const { signal, finish } = await layOut(panel, 1);
    panel.receive({ type: 'cancel-layout', layout: 7 });
    expect(signal.aborted).toBe(false);
    panel.receive({ type: 'cancel-layout', layout: 1 });
    expect(signal.aborted).toBe(true);
    finish(ENDED);
    await settle();
    expect(panel.sent).toHaveLength(1);
    expect(logged).toEqual([]);
  });

  it('ends when the panel closes', async () => {
    const panel = openPanel();
    const { signal, finish } = await layOut(panel, 1);
    panel.dispose();
    expect(signal.aborted).toBe(true);
    finish(ENDED);
    await settle();
    expect(logged).toEqual([]);
  });

  it('tells the page why it failed, and logs the line but not the message', async () => {
    const panel = openPanel({ diagram: 1 });
    const { finish } = await layOut(panel, 1);
    const result = { kind: 'error', reason: 'source', message: 'secret', line: 2 } as const;
    finish({ ok: true, result });
    await settle();
    expect(panel.sent[1]).toEqual({ type: 'layout-failed', layout: 1, message: 'Line 5: secret' });
    expect(logged).toEqual([
      expect.stringMatching(/^error big\.puml: no graph after \d+\.\d s: error \(source\), line 5$/),
    ]);
  });

  it('says when the diagram is gone, and when the file cannot be read', async () => {
    const panel = openPanel({ diagram: 1 });
    read = async () => '@startuml\nA -> B\n@enduml\n';
    await layOut(panel, 1);
    read = async () => {
      throw new Error('No such file: /secret');
    };
    await layOut(panel, 2);
    expect(exports).toEqual([]);
    expect(panel.sent.slice(1)).toEqual([
      { type: 'layout-failed', layout: 1, message: 'This diagram is no longer in the file.' },
      { type: 'layout-failed', layout: 2, message: 'The file could not be read.' },
    ]);
    expect(logged.join()).not.toContain('secret');
  });
});

it('logs what the page reports without any message, and passes it on', () => {
  const panel = openPanel();
  const messages: FromWebview[] = [
    { type: 'result', result: { status: 'ready', nodes: 3, edges: 2 } },
    { type: 'result', result: { status: 'needs-layout', nodes: 3, positioned: 1 } },
    { type: 'result', result: { status: 'cancelled' } },
    { type: 'result', result: { status: 'error' } },
    { type: 'failed', message: 'secret' },
    { type: 'violation', directive: 'img-src', blocked: 'data' },
  ];
  messages.forEach((message) => panel.receive(message));
  expect(logged).toEqual([
    'info big.puml: ready, 3 nodes, 2 edges',
    'info big.puml: 1 of 3 nodes have positions',
    'info big.puml: cancelled',
    'error big.puml: error, see the panel',
    'error big.puml: the page failed',
    'error big.puml: the content policy blocked data (img-src)',
  ]);
  expect(seen.slice(1)).toEqual(messages);
});
