// SPDX-License-Identifier: MIT
/**
 * Pure preview helpers — webview HTML wrapping. No `vscode` dependency and no
 * rendering (that runs in a terminable worker; see `render-service.ts`), so
 * this stays trivially unit-testable.
 */
import { escapeHtml } from '@knowvah/plantuml-core';
import type { RenderResponse } from './render-service.js';

function errorMarkup(message: string): string {
  return `<div class="error" role="alert">${escapeHtml(message)}</div>`;
}

/**
 * Wrap a render result in a complete, theme-aware webview document.
 *
 * A failed render becomes a visible error panel, never an empty body — a blank
 * webview is indistinguishable from a broken extension.
 *
 * `cspSource` is the webview's `webview.cspSource` (its allowed asset origin).
 */
export function previewDocument(result: RenderResponse, cspSource: string): string {
  const body = result.ok ? result.svg : errorMarkup(result.message);
  const csp = [
    "default-src 'none'",
    `style-src ${cspSource} 'unsafe-inline'`,
    `img-src ${cspSource} data:`,
  ].join('; ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<style>${STYLE}</style>
</head>
<body>${body}</body>
</html>`;
}

const STYLE = `
  body { margin: 0; padding: 16px; text-align: center;
    color: var(--vscode-editor-foreground);
    background: var(--vscode-editor-background); }
  svg { max-width: 100%; height: auto; }
  .plantuml-diagram-error, .error { display: inline-block; text-align: left;
    padding: 12px 16px; border-radius: 6px;
    border: 1px solid var(--vscode-inputValidation-errorBorder, #e5534b);
    background: var(--vscode-inputValidation-errorBackground, rgba(229,83,75,.1));
    color: var(--vscode-errorForeground, #e5534b);
    font-family: var(--vscode-editor-font-family, monospace); }
  .plantuml-diagram-error pre { overflow-x: auto; white-space: pre-wrap;
    word-break: break-word; }
  .plantuml-diagram-note { opacity: .75; font-size: .9em; }
`;
