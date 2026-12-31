// SPDX-License-Identifier: MIT
/**
 * Owns the preview webviews: one panel per source document, refreshed when that
 * document changes. The page itself is made in `preview.ts`, and drawn in
 * `render-service.ts`, without the `vscode` API.
 */
import * as vscode from 'vscode';
import type { ThemeName } from '@knowvah/plantuml-core';
import { includeFolder } from './include-folder.js';
import { NewestWins } from './newest-wins.js';
import { previewDocument } from './preview.js';
import type { PlantUmlRenderService } from './render-service.js';

const VIEW_TYPE = 'plantuml.preview';

/** A preview, and the document it shows. */
interface Preview {
  panel: vscode.WebviewPanel;
  document: vscode.TextDocument;
}

export class PreviewManager {
  private readonly previews = new Map<string, Preview>();
  private readonly renders = new NewestWins();

  constructor(
    private readonly renderer: Pick<PlantUmlRenderService, 'render'>,
    private readonly onTimeout: (file: vscode.Uri) => void,
  ) {}

  /** Open (or reveal) the preview for a document, beside its editor. */
  show(document: vscode.TextDocument): void {
    const key = document.uri.toString();
    const existing = this.previews.get(key);
    existing?.panel.reveal(vscode.ViewColumn.Beside, true);
    const preview = { panel: existing?.panel ?? this.createPanel(document), document };
    this.previews.set(key, preview);
    this.startRender(key, preview);
  }

  /** Renders the document's preview, if one is open, once typing pauses. */
  changed(document: vscode.TextDocument): void {
    const key = document.uri.toString();
    const open = this.previews.get(key);
    if (open === undefined) return;
    // A file that was closed and opened again has a new document.
    const preview = { panel: open.panel, document };
    this.previews.set(key, preview);
    this.renders.startSoon(key, (signal) => this.render(preview, signal));
  }

  /** Renders every open preview now, as after a changed setting. */
  refreshAll(): void {
    for (const [key, preview] of this.previews) this.startRender(key, preview);
  }

  /** The file in the active preview. */
  activeFile(): vscode.Uri | undefined {
    return [...this.previews.values()].find(({ panel }) => panel.active)?.document.uri;
  }

  dispose(): void {
    this.renders.dispose();
    for (const { panel } of [...this.previews.values()]) panel.dispose();
    this.previews.clear();
  }

  private createPanel(document: vscode.TextDocument): vscode.WebviewPanel {
    const key = document.uri.toString();
    const panel = vscode.window.createWebviewPanel(
      VIEW_TYPE,
      `Preview ${document.fileName.split(/[\\/]/).pop() ?? ''}`,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: false, retainContextWhenHidden: true },
    );
    panel.onDidDispose(() => {
      this.previews.delete(key);
      this.renders.cancel(key);
    });
    return panel;
  }

  private startRender(key: string, preview: Preview): void {
    this.renders.start(key, (signal) => this.render(preview, signal));
  }

  private async render({ panel, document }: Preview, signal: AbortSignal): Promise<void> {
    const request = {
      source: document.getText(),
      theme: configuredTheme(),
      basePath: includeFolder(document.uri),
    };
    const result = await this.renderer.render(request, signal);
    // The panel was closed, or newer text is being rendered.
    if (signal.aborted) return;
    panel.webview.html = previewDocument(result, panel.webview.cspSource);
    if (!result.ok && result.timedOut) this.onTimeout(document.uri);
  }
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
