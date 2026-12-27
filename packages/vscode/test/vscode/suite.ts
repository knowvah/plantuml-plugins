// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { readPreview } from './devtools.js';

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
