// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, afterEach, before, describe, it } from 'mocha';
import * as vscode from 'vscode';
import type { FromWebview } from '../../src/explorer-protocol.js';
import type { PlantUmlExtensionApi } from '../../src/extension.js';
import { inWebview, inWorkbench, readPreview, until } from './devtools.js';

const FOLDER = process.env.PLANTUML_TEST_FILES!;
const FENCE = '```';

/** Opens a new file and its preview. */
async function preview(name: string, source: string): Promise<vscode.TextEditor> {
  const path = join(FOLDER, name);
  writeFileSync(path, source);
  const editor = await vscode.window.showTextDocument(vscode.Uri.file(path));
  await vscode.commands.executeCommand('plantuml.showPreview');
  return editor;
}

afterEach(async () => {
  await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
});

describe('the .puml preview', () => {
  it('draws the diagram and follows edits', async () => {
    const editor = await preview('plain.puml', '@startuml\nAlice -> Bob : hello\n@enduml\n');
    assert.equal((await readPreview('Alice')).diagrams, 1);
    await editor.edit((edit) => edit.replace(new vscode.Range(1, 0, 1, 5), 'Carol'));
    const { text } = await readPreview('Carol');
    assert.ok(!text.includes('Alice'), text);
  });

  it('resolves C4 and local includes, and draws every diagram', async () => {
    writeFileSync(join(FOLDER, 'people.iuml'), 'Person(ann, "Included Ann")\n');
    const c4 = '@startuml\n!include <C4/C4_Context>\n!include people.iuml\nSystem(sys, "Shop")\nRel(ann, sys, "Uses")\n@enduml\n';
    await preview('c4.puml', `${c4}@startuml\nSecond -> Third\n@enduml\n`);
    const { diagrams, text } = await readPreview('Included Ann');
    assert.equal(diagrams, 2);
    assert.match(text, /Shop/);
    assert.match(text, /Third/);
  });

  it('shows an error for an include it cannot find', async () => {
    await preview('missing.puml', '@startuml\n!include <nosuch/thing>\nA -> B\n@enduml\n');
    const { diagrams, text } = await readPreview('nosuch');
    assert.equal(diagrams, 0);
    assert.match(text, /not in the built-in libraries/);
  });
});

describe('error marks', () => {
  const SOURCE = '@startuml\nA -> B\n  not valid (\n@enduml\n';
  const WAIT_MS = 10_000;

  /** The marks of `uri`, once there are `count` of them. */
  async function marksOf(uri: vscode.Uri, count: number): Promise<vscode.Diagnostic[]> {
    const deadline = Date.now() + WAIT_MS;
    for (;;) {
      const marks = vscode.languages.getDiagnostics(uri);
      if (marks.length === count) return marks;
      assert.ok(Date.now() < deadline, `Expected ${count} marks, got ${JSON.stringify(marks)}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  async function openWrongFile(name: string): Promise<vscode.TextEditor> {
    const path = join(FOLDER, name);
    writeFileSync(path, SOURCE);
    return vscode.window.showTextDocument(vscode.Uri.file(path));
  }

  it('appear on the wrong line, and go away when it is fixed', async () => {
    const editor = await openWrongFile('wrong.puml');
    const { uri } = editor.document;
    const [mark] = await marksOf(uri, 1);
    assert.deepEqual(mark.range, new vscode.Range(2, 2, 2, 13));
    assert.equal(mark.message, 'Syntax Error?');
    assert.equal(mark.source, 'plantuml');
    assert.equal(mark.severity, vscode.DiagnosticSeverity.Error);
    await editor.edit((edit) => edit.replace(mark.range, 'B -> C'));
    await marksOf(uri, 0);
  });

  it('go away when turned off, and come back when turned on', async () => {
    const { uri } = (await openWrongFile('setting.puml')).document;
    await marksOf(uri, 1);
    const settings = vscode.workspace.getConfiguration('plantuml.validate');
    await settings.update('enabled', false, vscode.ConfigurationTarget.Global);
    await marksOf(uri, 0);
    await settings.update('enabled', undefined, vscode.ConfigurationTarget.Global);
    await marksOf(uri, 1);
  });

  it('go away when the file is no longer PlantUML', async () => {
    const { document } = await openWrongFile('language.puml');
    await marksOf(document.uri, 1);
    await vscode.languages.setTextDocumentLanguage(document, 'plaintext');
    await marksOf(document.uri, 0);
  });
});

describe('the explorer', () => {
  type Summary = Extract<FromWebview, { type: 'result' }>['result'];

  const uml = (...lines: string[]) => ['@startuml', ...lines, '@enduml', ''].join('\n');
  const SMALL = uml('[Ann] --> [Bob]');
  /** A chain with links across it takes far longer than a test to lay out. */
  const SLOW = uml(
    ...Array.from({ length: 999 }, (_, i) => `[c${i}] --> [c${i + 1}]`),
    ...Array.from({ length: 300 }, (_, i) => `[c${(i * 37) % 1000}] --> [c${(i * 11) % 1000}]`),
  );

  let messages: FromWebview[] = [];
  let listener: vscode.Disposable;
  const results = (): Summary[] =>
    messages.flatMap((message) => (message.type === 'result' ? [message.result] : []));
  const nextResult = (count = 1) => until(`result ${count}`, () => results()[count - 1]);
  const panels = () =>
    vscode.window.tabGroups.all.flatMap(({ tabs }) => tabs).filter(({ input }) =>
      input instanceof vscode.TabInputWebview && input.viewType.endsWith('plantuml.explorer'));

  async function explore(name: string, source: string): Promise<vscode.TextEditor> {
    const path = join(FOLDER, name);
    writeFileSync(path, source);
    const editor = await vscode.window.showTextDocument(vscode.Uri.file(path));
    await vscode.commands.executeCommand('plantuml.openInExplorer');
    return editor;
  }
  const replaceAll = async ({ document }: vscode.TextEditor, text: string) => {
    const edit = new vscode.WorkspaceEdit();
    const end = document.lineAt(document.lineCount - 1).range.end;
    edit.replace(document.uri, new vscode.Range(new vscode.Position(0, 0), end), text);
    await vscode.workspace.applyEdit(edit);
    // An unsaved file would keep VS Code from closing.
    await document.save();
  };
  const pressReload = (reason: string) =>
    inWebview('Reload', `
      if (!page.getElementById('changed').textContent.includes('${reason}')) return undefined;
      if (page.getElementById('changed').hidden) return undefined;
      page.getElementById('reload').click();
      return true;`);
  const shows = (text: string) =>
    inWebview(`the text "${text}"`, `
      return page.getElementById('stage')?.textContent.includes('${text}') || undefined;`);
  const log = () => {
    const folder = join(FOLDER, 'u/logs'); // `run.mts` puts VS Code's own files in `u`.
    const files = readdirSync(folder, { recursive: true, encoding: 'utf8' });
    const ours = files.filter((path) => path.endsWith('PlantUML Explorer.log'));
    return ours.map((path) => readFileSync(join(folder, path), 'utf8')).join('');
  };

  before(async () => {
    const extension = vscode.extensions.getExtension<PlantUmlExtensionApi>('knowvah.plantuml-vscode');
    const { explorer } = await extension!.activate();
    listener = explorer!.onMessage((message) => messages.push(message));
  });
  after(() => listener.dispose());
  afterEach(async () => {
    const problems = messages.filter(({ type }) => type === 'violation' || type === 'failed');
    messages = [];
    await vscode.commands.executeCommand('notifications.clearAll');
    assert.deepEqual(problems, []);
  });

  it('opens a component diagram with a package, a note and C4, in the current column', async () => {
    await explore('shop.puml', uml(
      '!include <C4/C4_Context>',
      'Person(ann, "Ann")',
      'package "Shop" {',
      '  [Basket] --> [Payment]',
      '}',
      'note right of Payment : checked daily',
      'Rel(ann, Basket, "Uses")',
    ));
    // Three names and the note; the third edge ties the note to its component.
    assert.deepEqual(await nextResult(), { status: 'ready', nodes: 4, edges: 3 });
    assert.equal(vscode.window.tabGroups.all.length, 1);
    assert.deepEqual(panels().map(({ label, isActive }) => [label, isActive]), [['Explore shop.puml', true]]);
  });

  it('finds a component by its name, and logs neither', async () => {
    await explore('search.puml', SMALL.replace('Bob', 'SecretBob'));
    await nextResult();
    await inWebview('the search box', `
      page.querySelector('#stage button').click();
      const input = page.querySelector('#stage input');
      input.value = 'secretb';
      input.dispatchEvent(new InputEvent('input'));
      return true;`);
    const found = await inWebview<string>('one match', `
      const rows = page.querySelectorAll('[role="option"]');
      return rows.length === 1 ? rows[0].textContent : undefined;`);
    assert.equal(found, 'SecretBob');
    const text = await until('the log', () => {
      const written = log();
      return written.includes('search.puml: ready, 2 nodes, 1 edges') ? written : undefined;
    });
    assert.match(text, /search\.puml: exported 2 nodes and 1 edges in \d+\.\d s/);
    assert.doesNotMatch(text + JSON.stringify(messages), /secretb/i);
  });

  it('zooms, focuses on one part, and shows the details of a component', async () => {
    const chain = Array.from({ length: 60 }, (_, i) => `[part${i}] --> [part${i + 1}]`);
    await explore('tools.puml', uml(...chain));
    await nextResult();
    /** The drawing, once it differs from `before` and nothing is being worked out. */
    const drawing = (before = '') => inWebview<string>('a new drawing', `
      const isBusy = page.querySelector('#stage [role="application"]').style.cursor !== '';
      const drawn = page.querySelector('#stage canvas[data-layer="exact"]').toDataURL();
      return !isBusy && drawn !== '${before}' ? drawn : undefined;`);
    const press = (label: string) => inWebview(`the button ${label}`, `
      const button = page.querySelector('#stage [aria-label^="${label}"]');
      button?.click();
      return button ? true : undefined;`);
    const whole = await drawing();
    await press('Zoom in');
    const near = await drawing(whole);
    await press('Focus');
    await drawing(near);
    await inWebview('the search box', `
      page.querySelector('#stage button').click();
      const input = page.querySelector('#stage input');
      input.value = 'part42';
      input.dispatchEvent(new InputEvent('input'));
      return true;`);
    await inWebview('the match', `
      const row = page.querySelector('[role="option"]');
      row?.click();
      return row ? true : undefined;`);
    const details = await inWebview<string>('its details', `return page.querySelector('dl')?.textContent;`);
    assert.match(details, /component/);
  });

  const TYPES: [string, string, Summary][] = [
    ['sequence', uml('Ann -> Bob : hello'), { status: 'ready', nodes: 2, edges: 1 }],
    ['class', uml('class Ann', 'class Bob', 'Ann --> Bob'), { status: 'ready', nodes: 2, edges: 1 }],
    ['state', uml('[*] --> Idle', 'Idle --> Busy'), { status: 'ready', nodes: 3, edges: 2 }],
    ['ELK', uml('!pragma layout elk', '[Ann] --> [Bob]'), { status: 'ready', nodes: 2, edges: 1 }],
  ];
  for (const [type, source, expected] of TYPES) {
    it(`opens a ${type} diagram`, async () => {
      await explore(`${type}.puml`, source);
      assert.deepEqual(await nextResult(), expected);
    });
  }

  it('draws a sprite, which its content policy allows', async () => {
    const rows = Array.from({ length: 16 }, () => 'F'.repeat(16));
    await explore('sprite.puml', uml(
      'sprite $dot [16x16/16] {', ...rows, '}',
      'rectangle "<$dot,scale=4,color=#ff0000>" as a',
    ));
    assert.deepEqual(await nextResult(), { status: 'ready', nodes: 1, edges: 0 });
    await inWebview('the red sprite', `
      const canvas = page.querySelector('#stage canvas[data-layer="exact"]');
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const isRed = (i) => data[i] > 200 && data[i + 1] < 60 && data[i + 2] < 60 && data[i + 3] > 200;
      for (let i = 0; i < data.length; i += 4) if (isRed(i)) return true;
      return undefined;`);
  });

  it('says which types it can show for a mind map', async () => {
    await explore('map.puml', '@startmindmap\n* a\n** b\n@endmindmap\n');
    await shows('It shows sequence, class, object, component');
    assert.deepEqual(await nextResult(), { status: 'error' });
  });

  it('can be cancelled during a slow layout, and Reload works after it', async () => {
    const editor = await explore('slow.puml', SLOW);
    await shows('Laying out');
    await inWebview('Cancel', `
      const button = [...page.querySelectorAll('#stage button')].find((item) => item.textContent === 'Cancel');
      button?.click();
      return button ? true : undefined;`);
    assert.deepEqual(await nextResult(), { status: 'cancelled' });
    await replaceAll(editor, SMALL);
    await pressReload('File changed');
    assert.deepEqual(await nextResult(2), { status: 'ready', nodes: 2, edges: 1 });
  });

  it('shows a bar after an edit, and draws the new text only on Reload', async () => {
    const editor = await explore('edit.puml', SMALL);
    await nextResult();
    await replaceAll(editor, uml('[Ann] --> [Bob]', '[Bob] --> [Cid]'));
    await inWebview('the bar', `return page.getElementById('changed').hidden ? undefined : true;`);
    assert.equal(results().length, 1);
    await pressReload('File changed');
    assert.deepEqual(await nextResult(2), { status: 'ready', nodes: 3, edges: 2 });
  });

  it('opens from the button on the preview', async () => {
    await preview('button.puml', SMALL);
    await readPreview('Ann');
    await vscode.commands.executeCommand('workbench.action.focusNextGroup');
    await inWorkbench('the button', `
      const button = document.querySelector('.editor-group-container.active .editor-actions a[aria-label^="Open in Explorer"]');
      button?.click();
      return button ? true : undefined;`);
    assert.deepEqual(await nextResult(), { status: 'ready', nodes: 2, edges: 1 });
    assert.deepEqual(panels().map(({ label }) => label), ['Explore button.puml']);
  });

  it('lists several diagrams, with the one at the cursor first', async () => {
    const path = join(FOLDER, 'several.puml');
    writeFileSync(path, SMALL + uml('title The second', '[Ann] --> [Bob]', '[Bob] --> [Cid]'));
    const selection = new vscode.Range(4, 0, 4, 0);
    await vscode.window.showTextDocument(vscode.Uri.file(path), { selection });
    const opened = vscode.commands.executeCommand('plantuml.openInExplorer');
    await inWorkbench('the list', `
      const list = document.querySelector('.quick-input-widget');
      return list && list.style.display !== 'none' && list.textContent.includes('The second') || undefined;`);
    await vscode.commands.executeCommand('workbench.action.acceptSelectedQuickOpenItem');
    await opened;
    assert.deepEqual(await nextResult(), { status: 'ready', nodes: 3, edges: 2 });
    assert.deepEqual(panels().map(({ label }) => label), ['Explore several.puml (The second)']);
  });

  it('is offered when the preview runs out of time', async () => {
    const settings = vscode.workspace.getConfiguration('plantuml.preview');
    await settings.update('renderTimeoutSeconds', 1, vscode.ConfigurationTarget.Global);
    try {
      await preview('timeout.puml', SLOW);
      await inWorkbench('the offer', `
        const items = [...document.querySelectorAll('.notification-list-item')];
        return items.some((item) => item.textContent.includes('The preview ran out of time')) || undefined;`);
    } finally {
      await settings.update('renderTimeoutSeconds', undefined, vscode.ConfigurationTarget.Global);
    }
  });
});

describe('the Markdown preview', () => {
  it('draws plantuml fences', async () => {
    const source = `${FENCE}plantuml\n@startuml\nDave -> Erin\n@enduml\n${FENCE}\n`;
    const html = await vscode.commands.executeCommand<string>('markdown.api.render', source);
    assert.match(html, /<svg[\s\S]*Dave[\s\S]*<\/svg>/);
  });

  it('resolves C4 and local includes, and draws every diagram', async () => {
    writeFileSync(join(FOLDER, 'team.iuml'), 'Person(zoe, "Included Zoe")\n');
    const path = join(FOLDER, 'doc.md');
    const c4 = '@startuml\n!include <C4/C4_Context>\n!include team.iuml\n@enduml';
    writeFileSync(path, `${FENCE}plantuml\n${c4}\n@startuml\nFay -> Gus\n@enduml\n${FENCE}\n`);
    const document = await vscode.workspace.openTextDocument(path);
    const html = await vscode.commands.executeCommand<string>('markdown.api.render', document);
    assert.equal(html.match(/<svg/g)?.length, 2, html);
    assert.match(html, /Zoe/);
    assert.match(html, /Gus/);
  });

  it('draws a diagram with the ELK layout', async () => {
    const elk = '@startuml\n!pragma layout elk\n[Ivy] --> [Jan]\n@enduml';
    const source = `${FENCE}plantuml\n${elk}\n${FENCE}\n`;
    const html = await vscode.commands.executeCommand<string>('markdown.api.render', source);
    assert.match(html, /<svg[\s\S]*Ivy[\s\S]*<\/svg>/);
  });

  it('leaves fences alone when turned off', async () => {
    const settings = vscode.workspace.getConfiguration('plantuml.markdownPreview');
    await settings.update('enabled', false, vscode.ConfigurationTarget.Global);
    const source = `${FENCE}plantuml\nHal -> Ida\n${FENCE}\n`;
    const html = await vscode.commands.executeCommand<string>('markdown.api.render', source);
    await settings.update('enabled', undefined, vscode.ConfigurationTarget.Global);
    assert.doesNotMatch(html, /<svg/);
    assert.match(html, /Hal/);
  });
});
