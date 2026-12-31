// SPDX-License-Identifier: MIT
/**
 * Extension entry point. Wires these together:
 *
 *  - the `.puml` live preview (a webview fed by a terminable worker thread),
 *  - the error marks in the editor, from a worker thread of their own,
 *  - the Markdown-preview fence renderer (via `extendMarkdownIt`),
 *  - configuration, read per render so changes need no window reload.
 */
import * as vscode from 'vscode';
import type { MarkdownIt } from 'markdown-it';
import { CheckService } from './check-service.js';
import { Diagnostics, LANGUAGE_ID, VALIDATION_SETTING } from './diagnostics.js';
import { extendMarkdownIt } from './markdown.js';
import {
  PreviewManager,
  configuredTheme,
  configuredTimeoutMs,
  markdownEnabled,
} from './preview-manager.js';
import { PlantUmlRenderService } from './render-service.js';

const LOG_NAME = 'PlantUML Explorer';

/** What VS Code reads off the activate() result to extend the Markdown preview. */
export interface PlantUmlExtensionApi {
  extendMarkdownIt(md: MarkdownIt): MarkdownIt;
}

function registerDiagnostics(context: vscode.ExtensionContext, workerPath: string): void {
  const { workspace } = vscode;
  const log = vscode.window.createOutputChannel(LOG_NAME, { log: true });
  const checker = new CheckService(workerPath);
  const diagnostics = new Diagnostics(checker, log);
  context.subscriptions.push(
    log,
    checker,
    diagnostics,
    workspace.onDidOpenTextDocument((document) => diagnostics.opened(document)),
    workspace.onDidCloseTextDocument((document) => diagnostics.closed(document)),
    workspace.onDidChangeTextDocument(({ document }) => diagnostics.changed(document)),
    workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(VALIDATION_SETTING)) diagnostics.settingChanged();
    }),
  );
  // Those that were open before this extension started.
  workspace.textDocuments.forEach((document) => diagnostics.opened(document));
}

export function activate(context: vscode.ExtensionContext): PlantUmlExtensionApi {
  const workerPath = vscode.Uri.joinPath(
    context.extensionUri,
    'dist',
    'render-worker.js',
  ).fsPath;

  // The timeout is a getter, not a value: a changed setting takes effect on the
  // next render rather than on the next window reload.
  const renderer = new PlantUmlRenderService(workerPath, configuredTimeoutMs);
  const previews = new PreviewManager(renderer);

  registerDiagnostics(context, workerPath);

  context.subscriptions.push(
    { dispose: () => renderer.disposeAll() },
    { dispose: () => previews.dispose() },

    vscode.commands.registerCommand('plantuml.showPreview', () => {
      const editor = vscode.window.activeTextEditor;
      if (editor !== undefined) previews.show(editor.document);
    }),

    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.languageId === LANGUAGE_ID) {
        previews.changed(event.document);
      }
    }),

    // The previews only render again when their text changes or they are told to.
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('plantuml')) {
        previews.refreshAll();
        void vscode.commands.executeCommand('markdown.preview.refresh');
      }
    }),
  );

  return {
    extendMarkdownIt: (md: MarkdownIt) =>
      extendMarkdownIt(md, { theme: configuredTheme, enabled: markdownEnabled }),
  };
}

export function deactivate(): void {
  // Disposables registered in activate() handle teardown.
}
