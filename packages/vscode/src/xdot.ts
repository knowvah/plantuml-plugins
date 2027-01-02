// SPDX-License-Identifier: MIT
/** Diagrams as xdot, with the extension's own includes. No `vscode` dependency. */
import { renderDiagramXdot, type DiagramXdot } from '@knowvah/plantuml-core/browser';
import { Includes } from './includes.js';

/** The pages of one diagram. An include that was not found is explained in terms of the editor. */
export function xdotPages(
  source: string,
  basePath?: string,
  draw: typeof renderDiagramXdot = renderDiagramXdot,
): DiagramXdot[] {
  const includes = new Includes(basePath);
  return draw(source, { includeStore: includes }).map((page) => {
    if (page.kind !== 'error') return page;
    // The engine calls some includes that are not found an error of the source.
    return { ...page, message: includes.problem() ?? page.message };
  });
}

/** One page of a diagram, counted from 0. A diagram that gives no graph has one result for all pages. */
export function xdotPage(
  source: string,
  page: number,
  basePath?: string,
  draw?: typeof renderDiagramXdot,
): DiagramXdot {
  const pages = xdotPages(source, basePath, draw);
  if (pages.length === 1 && pages[0].kind !== 'graph') return pages[0];
  return (
    pages[page] ?? {
      kind: 'error',
      reason: 'source',
      message: `This diagram has no page ${page + 1} any more.`,
    }
  );
}
