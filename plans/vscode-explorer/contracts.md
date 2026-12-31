# Contracts

## Diagrams

`packages/vscode/src/diagrams.ts` (T3), used by the check, the preview's fallback and the explorer:

```ts
export interface Diagram {
  /** From its `@start…` line up to the next one or the end of the file. The whole text if there is no `@start…`. */
  source: string;
  /** Line of the file, counted from 0, on which `source` begins. */
  firstLine: number;
}
export function splitDiagrams(text: string): Diagram[];
```

## Export

`packages/core/src/browser.ts` (T1):

```ts
export type DiagramXdot =
  | { kind: 'graph'; xdot: string; nodes: number; edges: number }
  | { kind: 'unsupported'; diagramType: string }
  /** `line` counts from 1 in `source` as the caller passed it. `internal` is a fault of the engine, not of the diagram. */
  | { kind: 'error'; reason: 'source' | 'include' | 'internal'; message: string; line?: number };

/** One result per page (`newpage`). Never throws. */
export function renderDiagramXdot(source: string, opts?: { includeStore?: BrowserRenderOptions['includeStore'] }): DiagramXdot[];
```

## Check

`packages/vscode/src/check.ts` (T3), no `vscode` import:

```ts
/** `line` counts from 0 in the file. */
export interface Problem { line: number; message: string }
export function check(text: string, basePath?: string): Problem[];
```

At most one problem per diagram, because both checkers stop at the first.

## Worker requests

The worker takes one request at a time. `render` stays as it is today.

| Request | Answer | Task |
|---|---|---|
| `{ kind: 'render', source, theme, basePath }` | `{ ok: true, svg }` or `{ ok: false, message }` | T2 |
| `{ kind: 'check', source, basePath }` | `{ ok: true, problems }` or `{ ok: false, message }` | T3 |
| `{ kind: 'xdot', source, page, basePath }` | `{ ok: true, result: DiagramXdot }` or `{ ok: false, message }` | T5 |

A caller can end a request with an `AbortSignal`. Ending it ends the thread.

## Page

`packages/vscode/src/explorer-protocol.ts` (T6). As in `dot-vscode`, with one difference: `open` carries no bytes,
because the page makes the stub (D3).

```ts
export type ToWebview =
  | { type: 'open'; controlsCorner?: ControlsCorner }
  | { type: 'changed' }
  | { type: 'laid-out'; layout: number; bytes: ArrayBuffer }
  | { type: 'layout-failed'; layout: number; message: string };
export type FromWebview =
  | { type: 'ready' } | { type: 'reload' }
  | { type: 'lay-out'; layout: number } | { type: 'cancel-layout'; layout: number }
  | { type: 'result'; result: OpenSummary }
  | { type: 'controls-moved'; corner: ControlsCorner }
  | { type: 'failed'; message: string }
  | { type: 'violation'; directive: string; blocked: string };
```

`OpenSummary` never holds an error's message, because the message may quote the diagram.

Content policy, with a new nonce for each page. Do not loosen it:

```
default-src 'none'; script-src 'nonce-…'; worker-src blob:; img-src blob:; style-src 'nonce-…'
```
