// SPDX-License-Identifier: MIT
/** Draws every diagram in a source at once, with its includes. No `vscode` dependency. */
import {
  DEFAULT_WRAPPER_CLASS,
  errorPanelHtml,
  escapeHtml,
  type ThemeName,
} from '@knowvah/plantuml-core';
import { renderDiagram, type ElkBackend } from '@knowvah/plantuml-core/browser';
import { splitDiagrams } from './diagrams.js';
import { Includes } from './includes.js';

export interface RenderSourceOptions {
  theme?: ThemeName;
  wrapperClass?: string;
  /** The folder that relative includes start from, if the document is on disk. */
  basePath?: string;
  /** For diagrams with the ELK layout. */
  elk?: ElkBackend;
}

function renderOne(source: string, options: RenderSourceOptions): string {
  const cls = options.wrapperClass ?? DEFAULT_WRAPPER_CLASS;
  const includes = new Includes(options.basePath);
  const html = renderDiagram(source, {
    theme: options.theme,
    wrapperClass: cls,
    includeStore: includes,
    elk: options.elk,
  });
  if (html.startsWith('<svg')) return `<div class="${escapeHtml(cls)}">${html}</div>\n`;
  const problem = includes.problem();
  return problem === undefined ? html : errorPanelHtml(problem, source, cls);
}

/** A diagram that cannot be drawn becomes an error panel. The others still show. */
export function renderSource(source: string, options: RenderSourceOptions = {}): string {
  return splitDiagrams(source).map((diagram) => renderOne(diagram.source, options)).join('');
}
