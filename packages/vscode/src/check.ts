// SPDX-License-Identifier: MIT
/**
 * Finds the errors in a file. The grammar answers first, because it is fast. It
 * rejects some valid diagrams, so the engine has the last word. No `vscode`
 * dependency.
 */
import { renderDiagramXdot, type DiagramXdot } from '@knowvah/plantuml-core/browser';
import { splitDiagrams, type Diagram } from './diagrams.js';
import { grammarAccepts } from './grammar.js';
import { Includes } from './includes.js';

/** `line` counts from 0 in the file. */
export interface Problem {
  line: number;
  message: string;
}

/** Who judges a diagram. Tests replace them. */
export interface Judges {
  accepts: (block: string) => boolean;
  draw: typeof renderDiagramXdot;
}

const JUDGES: Judges = { accepts: grammarAccepts, draw: renderDiagramXdot };
const START_LINE = /^[ \t]*@start\w/i;
/** A start line that is repeated at once. The engine starts again at the second, and nothing is lost. */
const ONLY_START_LINE = /^[ \t]*@start.*\s*$/i;
/** A diagram up to its end line. What follows is not part of it. */
const BLOCK = /^[\s\S]*?^[ \t]*@end\w+.*$/im;
/** The grammar does not look into included files. */
const INCLUDE = /^[ \t]*!include/im;

function isSurelyValid(source: string, accepts: Judges['accepts']): boolean {
  const block = BLOCK.exec(source)?.[0];
  return block !== undefined && !INCLUDE.test(block) && accepts(block);
}

type XdotError = Extract<DiagramXdot, { kind: 'error' }>;

/** An error of the diagram's author. An `internal` one is the engine's fault. */
function isAuthorError(page: DiagramXdot): page is XdotError {
  return page.kind === 'error' && page.reason !== 'internal';
}

function checkOne(
  { source, firstLine }: Diagram,
  basePath: string | undefined,
  { accepts, draw }: Judges,
): Problem[] {
  // Text without a start line may be meant for `!include`, and need the file that includes it.
  if (!START_LINE.test(source) || isSurelyValid(source, accepts)) return [];
  const includes = new Includes(basePath);
  const error = draw(source, { includeStore: includes }).find(isAuthorError);
  if (error === undefined) return [];
  // The engine calls some includes that are not found an error of the source.
  const message = includes.problem() ?? error.message;
  return [{ line: firstLine + (error.line ?? 1) - 1, message }];
}

/** At most one problem per diagram, because both judges stop at the first. */
export function check(text: string, basePath?: string, judges: Judges = JUDGES): Problem[] {
  return splitDiagrams(text)
    .filter(({ source }, i, all) => i === all.length - 1 || !ONLY_START_LINE.test(source))
    .flatMap((diagram) => checkOne(diagram, basePath, judges));
}
