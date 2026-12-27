// SPDX-License-Identifier: MIT
/**
 * Extension entry point. Wires three things together:
 *
 *  - the `.puml` live preview (a webview fed by a terminable worker thread),
 *  - the Markdown-preview fence renderer (via `extendMarkdownIt`),
 *  - configuration, read per render so changes need no window reload.
 */
import * as vscode from 'vscode';
import type { MarkdownIt } from 'markdown-it';
import { extendMarkdownIt } from './markdown.js';
import {
  PreviewManager,
  configuredTheme,
  configuredTimeoutMs,
  markdownEnabled,
} from './preview-manager.js';
import { PlantUmlRenderService } from './render-service.js';

const LANGUAGE_ID = 'plantuml';

/** What VS Code reads off the activate() result to extend the Markdown preview. */
export interface PlantUmlExtensionApi {
  extendMarkdownIt(md: MarkdownIt): MarkdownIt;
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

  context.subscriptions.push(
    { dispose: () => renderer.disposeAll() },
    { dispose: () => previews.dispose() },

    vscode.commands.registerCommand('plantuml.showPreview', () => {
      const editor = vscode.window.activeTextEditor;
      if (editor !== undefined) previews.show(editor.document);
    }),

    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.languageId === LANGUAGE_ID) {
        void previews.refresh(event.document);
      }
    }),

    // The Markdown preview only renders again when its text changes or it is told to.
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('plantuml')) {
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
