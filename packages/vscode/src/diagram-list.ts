// SPDX-License-Identifier: MIT
/** What a file offers to explore: its diagrams, and their pages. No `vscode` dependency. */
import { splitDiagrams, type Diagram } from './diagrams.js';

export interface DiagramChoice {
  /** Which diagram of the file, and which page of it. Both count from 0. */
  diagram: number;
  page: number;
  /** Its title, its name, or its number. */
  name: string;
  /** Line of the file, counted from 0, on which it begins. */
  line: number;
}

const TITLE = /^[ \t]*title[ \t]+(\S.*)$/im;
const START = /^[ \t]*@start(\w+)(?:[ \t]+(\S.*))?/i;
/** Only sequence diagrams have pages. */
const NEW_PAGE = /^[ \t]*newpage\b/i;

function nameOf(source: string, number: number): string {
  const [, type = 'uml', name] = START.exec(source) ?? [];
  const given = TITLE.exec(source)?.[1] ?? name;
  if (given !== undefined) return given.trim();
  return type.toLowerCase() === 'uml' ? `Diagram ${number}` : `Diagram ${number} (${type})`;
}

function choicesOf({ source, firstLine }: Diagram, diagram: number): DiagramChoice[] {
  const name = nameOf(source, diagram + 1);
  const breaks = source.split('\n').flatMap((text, line) => (NEW_PAGE.test(text) ? [line] : []));
  return [0, ...breaks].map((line, page) => ({
    diagram,
    page,
    name: breaks.length === 0 ? name : `${name}, page ${page + 1}`,
    line: firstLine + line,
  }));
}

/** The one at `cursorLine` comes first, and the others follow in their order. */
export function listDiagrams(text: string, cursorLine: number): DiagramChoice[] {
  const choices = splitDiagrams(text).flatMap(choicesOf);
  const after = choices.findIndex(({ line }) => line > cursorLine);
  const current = after === -1 ? choices.length - 1 : Math.max(0, after - 1);
  return [...choices.splice(current, 1), ...choices];
}
