import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDocument, resetEditor } from '../test/helpers/fake-vscode.js';
import { EDIT_DELAY_MS } from './newest-wins.js';
import { PreviewManager } from './preview-manager.js';
import type { Failure, RenderRequest, RenderResponse } from './worker-request.js';

vi.mock('vscode', async () => (await import('../test/helpers/fake-vscode.js')).vscode);

interface Render {
  request: RenderRequest;
  signal: AbortSignal;
  answer(svg: string): Promise<void>;
  fail(failure: Failure): Promise<void>;
}

/** A renderer whose answers the test gives, in the order it likes. */
function setUp() {
  const editor = resetEditor();
  const onTimeout = vi.fn();
  const renders: Render[] = [];
  const render = (request: RenderRequest, signal?: AbortSignal) =>
    new Promise<RenderResponse>((resolve) => {
      const settle = async (response: RenderResponse) => {
        resolve(response);
        await vi.advanceTimersByTimeAsync(0);
      };
      const answer = (svg: string) => settle({ ok: true, svg });
      renders.push({ request, signal: signal as AbortSignal, answer, fail: settle });
    });
  const manager = new PreviewManager({ render }, onTimeout);
  const file = new FakeDocument('/work/a.puml', 'first');
  const document = file as unknown as vscode.TextDocument;
  const type = (text: string) => {
    file.setText(text);
    manager.changed(document);
  };
  return { editor, renders, manager, document, type, onTimeout };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('PreviewManager', () => {
  it('renders at once when opened, from the folder of the file', () => {
    const { renders, manager, document } = setUp();
    manager.show(document);
    expect(renders.map(({ request }) => request)).toEqual([
      { source: 'first', theme: 'default', basePath: '/work' },
    ]);
  });

  it('renders the last of five quick edits, once', () => {
    const { renders, manager, document, type } = setUp();
    manager.show(document);
    for (const text of ['1', '2', '3', '4', '5']) type(text);
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(renders.map(({ request }) => request.source)).toEqual(['first', '5']);
  });

  it('keeps the newest text on show when an older render ends last', async () => {
    const { editor, renders, manager, document, type } = setUp();
    manager.show(document);
    type('second');
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(renders[0].signal.aborted).toBe(true);
    await renders[1].answer('<svg>new</svg>');
    await renders[0].answer('<svg>old</svg>');
    expect(editor.panels[0].pages).toHaveLength(1);
    expect(editor.panels[0].pages[0]).toContain('<svg>new</svg>');
  });

  it('starts no render, and shows none, once closed', async () => {
    const { editor, renders, manager, document, type } = setUp();
    manager.show(document);
    type('second');
    editor.panels[0].dispose();
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    await renders[0].answer('<svg>late</svg>');
    expect(renders).toHaveLength(1);
    expect(renders[0].signal.aborted).toBe(true);
    expect(editor.panels[0].pages).toEqual([]);
  });

  it('renders again at once, with the new theme, when a setting changes', () => {
    const { editor, renders, manager, document } = setUp();
    manager.show(document);
    editor.settings['plantuml.preview.theme'] = 'dark';
    manager.refreshAll();
    expect(renders.map(({ request }) => request.theme)).toEqual(['default', 'dark']);
  });

  it('reuses the panel of a file that is shown again', () => {
    const { editor, manager, document } = setUp();
    manager.show(document);
    manager.show(document);
    expect(editor.panels).toHaveLength(1);
    expect(editor.panels[0].reveals).toBe(1);
  });

  it('does nothing for a file without a preview', () => {
    const { renders, type } = setUp();
    type('second');
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(renders).toEqual([]);
  });

  it('reports a preview that ran out of time, and no other failure', async () => {
    const { editor, renders, manager, document, onTimeout } = setUp();
    manager.show(document);
    await renders[0].fail({ ok: false, message: 'Broken' });
    expect(onTimeout).not.toHaveBeenCalled();
    manager.refreshAll();
    await renders[1].fail({ ok: false, message: 'Too slow', timedOut: true });
    expect(onTimeout.mock.calls).toEqual([[document.uri]]);
    expect(editor.panels[0].pages.at(-1)).toContain('Too slow');
  });

  it('knows the file of the active preview', () => {
    const { editor, manager, document } = setUp();
    manager.show(document);
    expect(manager.activeFile()).toBeUndefined();
    editor.panels[0].active = true;
    expect(manager.activeFile()).toBe(document.uri);
  });

  it('closes its panels when disposed', () => {
    const { editor, renders, manager, document } = setUp();
    manager.show(document);
    manager.dispose();
    expect(renders[0].signal.aborted).toBe(true);
    expect(() => editor.panels[0].webview).toThrow('disposed');
  });
});
