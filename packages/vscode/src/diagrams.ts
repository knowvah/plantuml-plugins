// SPDX-License-Identifier: MIT
/** Finds the diagrams in a file. No `vscode` dependency. */

export interface Diagram {
  /** From its `@start…` line up to the next one or the end of the file. The whole text if there is no `@start…`. */
  source: string;
  /** Line of the file, counted from 0, on which `source` begins. */
  firstLine: number;
}

const START_LINE = /^[ \t]*@start\w+/gim;

/** A start line that is repeated at once. PlantUML starts again at the second, and nothing is lost. */
const ONLY_START_LINE = /^[ \t]*@start.*\s*$/i;

/** Splits at `@start…`, not at `@end…`, so that a diagram without its end still shows an error. */
export function splitDiagrams(text: string): Diagram[] {
  const starts = [...text.matchAll(START_LINE)].map(({ index }) => index);
  if (starts.length === 0) return [{ source: text, firstLine: 0 }];
  let firstLine = 0;
  let counted = 0;
  const diagrams = starts.map((start, i) => {
    firstLine += text.slice(counted, start).split('\n').length - 1;
    counted = start;
    return { source: text.slice(start, starts[i + 1]), firstLine };
  });
  return diagrams.filter(({ source }, i) => i === diagrams.length - 1 || !ONLY_START_LINE.test(source));
}
