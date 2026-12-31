// SPDX-License-Identifier: MIT
/** Turns the worker's answer into a graph for the explorer, or a text for the user. No `vscode` dependency. */
import type { DiagramXdot } from '@knowvah/plantuml-core/browser';
import { XDOT_LIMIT_HOURS } from './render-service.js';
import type { XdotResponse } from './worker-request.js';

/** The types that the engine gives as graphs, by its own names for them. */
const GRAPH_TYPES = [
  'sequence',
  'class',
  'object',
  'description',
  'state',
  'activity',
  'activity-legacy',
];
const NO_GRAPH =
  'The explorer cannot show this type of diagram. It shows sequence, class, object, component, ' +
  'deployment, use case, state and activity diagrams. The preview shows all types.';
const NO_ELK =
  'The explorer cannot show a diagram that uses the ELK layout. ' +
  'Remove "!pragma layout elk" to explore it, or use the preview.';
const EMPTY = 'The diagram is empty.';
const OUT_OF_TIME = `The layout was stopped after ${XDOT_LIMIT_HOURS} hours.`;

export type Export =
  | { ok: true; bytes: ArrayBuffer; nodes: number; edges: number }
  /** `message` may quote the diagram. `problem` and `line` can be logged. `line` counts from 1 in the file. */
  | { ok: false; message: string; problem: string; line?: number };

function describeError(
  { reason, message, line }: Extract<DiagramXdot, { kind: 'error' }>,
  firstLine: number,
): Export {
  const problem = `error (${reason})`;
  if (line === undefined) return { ok: false, message, problem };
  const lineInFile = firstLine + line;
  return { ok: false, message: `Line ${lineInFile}: ${message}`, problem, line: lineInFile };
}

/** @param firstLine - the line of the file, counted from 0, on which the diagram begins. */
export function toExport(response: XdotResponse, firstLine: number): Export {
  if (!response.ok) {
    return response.timedOut
      ? { ok: false, message: OUT_OF_TIME, problem: 'out of time' }
      : { ok: false, message: response.message, problem: 'the worker failed' };
  }
  const { result } = response;
  if (result.kind === 'error') return describeError(result, firstLine);
  if (result.kind === 'unsupported') {
    const isElk = GRAPH_TYPES.includes(result.diagramType);
    return { ok: false, message: isElk ? NO_ELK : NO_GRAPH, problem: isElk ? 'ELK layout' : 'no graph' };
  }
  const { xdot, nodes, edges } = result;
  if (nodes === 0) return { ok: false, message: EMPTY, problem: 'empty' };
  return { ok: true, bytes: new TextEncoder().encode(xdot).buffer, nodes, edges };
}
