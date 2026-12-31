import type * as vscode from 'vscode';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeDocument,
  Uri,
  editor,
  fakeContext,
  resetEditor,
} from '../test/helpers/fake-vscode.js';
import { registerExplorer, type ExplorerContext, type ExplorerFeature } from './explorer-commands.js';

vi.mock('vscode', async () => (await import('../test/helpers/fake-vscode.js')).vscode);

const COMMAND = 'plantuml.openInExplorer';
const ONE = '@startuml\nA -> B\n@enduml\n';
const THREE = '@startuml one\nA -> B\n@enduml\n@startuml two\nA -> B\n@enduml\n@startuml\nA -> B\n@enduml\n';

let explorer: ExplorerFeature;
let previewed: Uri | undefined;
const xdot = vi.fn(() => new Promise<never>(() => {}));

beforeEach(() => {
  resetEditor();
  previewed = undefined;
  xdot.mockClear();
  explorer = registerExplorer(fakeContext() as unknown as ExplorerContext, {
    exporter: { xdot },
    log: { info: () => {}, error: () => {} },
    previewedFile: () => previewed as unknown as vscode.Uri | undefined,
  });
});

/** Opens a file in an editor, with the cursor on `line`. */
function show(name: string, text: string, line = 0, languageId?: string): FakeDocument {
  const document = new FakeDocument(`/work/${name}`, text, languageId);
  editor.documents.push(document);
  editor.shown.unshift({ document, selection: { active: { line } } });
  return document;
}
const run = (...args: unknown[]) => editor.commands.get(COMMAND)?.(...args);
const titles = () => editor.panels.map(({ title }) => title);
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('the command', () => {
  it('opens the only diagram of the active file without a question', async () => {
    show('a.puml', ONE);
    await run();
    expect(titles()).toEqual(['Explore a.puml']);
    expect(editor.lists).toEqual([]);
    const [page] = editor.panels[0].pages;
    expect(page).toContain('src="https://webview.test/extension/dist/explorer.js"');
  });

  it('asks which diagram, with the one at the cursor first', async () => {
    show('a.puml', THREE, 4);
    editor.pick = 0;
    await run();
    expect(editor.lists).toEqual([['two', 'one', 'Diagram 3']]);
    expect(titles()).toEqual(['Explore a.puml (two)']);
    editor.panels[0].received.fire({ type: 'lay-out', layout: 1 });
    await settle();
    const source = '@startuml two\nA -> B\n@enduml\n';
    expect(xdot).toHaveBeenCalledWith({ source, page: 0, basePath: '/work' }, expect.anything());
  });

  it('opens nothing when the user leaves the list', async () => {
    show('a.puml', THREE);
    await run();
    expect(editor.lists).toHaveLength(1);
    expect(editor.panels).toEqual([]);
  });

  it('opens the previewed file from the button on the preview', async () => {
    const document = show('a.puml', ONE);
    show('b.puml', ONE);
    previewed = document.uri;
    await run(Uri.file('/webview-panel/preview'));
    expect(titles()).toEqual(['Explore a.puml']);
  });

  it('opens the file it is given', async () => {
    const document = show('a.puml', ONE);
    show('b.puml', ONE);
    await run(document.uri);
    expect(titles()).toEqual(['Explore a.puml']);
  });

  it('does nothing for another language, or without a file', async () => {
    await run();
    show('a.md', ONE, 0, 'markdown');
    await run();
    expect(editor.panels).toEqual([]);
    expect(editor.notices).toEqual([]);
  });

  it('says why a file cannot be opened', async () => {
    await run(Uri.file('/work/gone.puml'));
    expect(editor.notices).toEqual(['The explorer could not open this file: No such file']);
  });
});

describe('the panels', () => {
  it('keep the corner of the controls for the next session', async () => {
    show('a.puml', ONE);
    await run();
    editor.panels[0].received.fire({ type: 'controls-moved', corner: 'top-left' });
    expect([...editor.state.values()]).toEqual(['top-left']);
    editor.panels[0].received.fire({ type: 'ready' });
    expect(editor.panels[0].posted).toEqual([{ type: 'open', controlsCorner: 'top-left' }]);
  });

  it('hear of edits', async () => {
    const document = show('a.puml', ONE);
    await run();
    editor.changed.fire({ document, contentChanges: [{}] });
    expect(editor.panels[0].posted).toEqual([{ type: 'changed' }]);
  });

  it('close with the extension', async () => {
    show('a.puml', ONE);
    await run();
    explorer.dispose();
    expect(() => editor.panels[0].webview).toThrow('disposed');
    expect(editor.commands.size).toBe(0);
  });
});

describe('the offer', () => {
  const timeOut = async (document: FakeDocument) => {
    explorer.previewTimedOut(document.uri as unknown as vscode.Uri);
    await settle();
  };

  it('comes once for a file whose preview runs out of time twice', async () => {
    const [a, b] = [show('a.puml', ONE), show('b.puml', ONE)];
    await timeOut(a);
    await timeOut(a);
    expect(editor.notices).toEqual([expect.stringContaining('up to 2 hours')]);
    await timeOut(b);
    expect(editor.notices).toHaveLength(2);
    expect(editor.panels).toEqual([]);
  });

  it('opens the file when the user accepts', async () => {
    const document = show('a.puml', ONE);
    show('b.puml', ONE);
    editor.answer = 'Open in Explorer';
    await timeOut(document);
    expect(titles()).toEqual(['Explore a.puml']);
  });

  it('does not come for a file that was already explored', async () => {
    const document = show('a.puml', ONE);
    await run();
    await timeOut(document);
    expect(editor.notices).toEqual([]);
  });
});
