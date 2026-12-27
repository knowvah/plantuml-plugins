// SPDX-License-Identifier: MIT
/**
 * Owns the preview webviews: one panel per source document, refreshed when that
 * document changes. This is the only module besides `extension.ts` that touches
 * the `vscode` API, so everything testable lives in `preview.ts` and
 * `render-service.ts` instead.
 */
import { dirname } from 'node:path';
import * as vscode from 'vscode';
import type { ThemeName } from '@knowvah/plantuml-core';
import { previewDocument } from './preview.js';
import type { PlantUmlRenderService } from './render-service.js';

const VIEW_TYPE = 'plantuml.preview';

export class PreviewManager {
  private readonly panels = new Map<string, vscode.WebviewPanel>();

  constructor(private readonly renderer: PlantUmlRenderService) {}

  /** Open (or reveal) the preview for a document, beside its editor. */
  show(document: vscode.TextDocument): void {
    const key = document.uri.toString();
    const existing = this.panels.get(key);
    if (existing !== undefined) {
      existing.reveal(vscode.ViewColumn.Beside, true);
      void this.refresh(document);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      VIEW_TYPE,
      `Preview ${document.fileName.split(/[\\/]/).pop() ?? ''}`,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: false, retainContextWhenHidden: true },
    );
    panel.onDidDispose(() => this.panels.delete(key));
    this.panels.set(key, panel);
    void this.refresh(document);
  }

  /** Re-render the preview for a document, if one is open. */
  async refresh(document: vscode.TextDocument): Promise<void> {
    const panel = this.panels.get(document.uri.toString());
    if (panel === undefined) return;
    const result = await this.renderer.render({
      source: document.getText(),
      theme: configuredTheme(),
      basePath: includeFolder(document.uri),
    });
    // The panel may have been closed while the worker was running.
    if (this.panels.has(document.uri.toString())) {
      panel.webview.html = previewDocument(result, panel.webview.cspSource);
    }
  }

  dispose(): void {
    for (const panel of this.panels.values()) panel.dispose();
    this.panels.clear();
  }
}

/** Where a document's relative includes are read from, if it is on disk. */
function includeFolder(uri: vscode.Uri): string | undefined {
  return uri.scheme === 'file' ? dirname(uri.fsPath) : undefined;
}

export function configuredTheme(): ThemeName {
  return vscode.workspace
    .getConfiguration('plantuml.preview')
    .get<ThemeName>('theme', 'default');
}

/** Whether ` ```plantuml ` fences are drawn in the Markdown preview. */
export function markdownEnabled(): boolean {
  return vscode.workspace
    .getConfiguration('plantuml.markdownPreview')
    .get<boolean>('enabled', true);
}

export function configuredTimeoutMs(): number {
  const seconds = vscode.workspace
    .getConfiguration('plantuml.preview')
    .get<number>('renderTimeoutSeconds', 60);
  return Math.max(1, seconds) * 1000;
}
