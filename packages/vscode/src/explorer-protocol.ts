// SPDX-License-Identifier: MIT
/** Messages between the extension and the explorer's webview. Types only, so both sides can import it. */

import type { ControlsCorner } from '@knowvah/dot-explorer';

export type ToWebview =
  /** Show the panel's diagram as it is now. The page asks for it. The corner counts only the first time. */
  | { type: 'open'; controlsCorner?: ControlsCorner | undefined }
  /** The document no longer matches what is shown. */
  | { type: 'changed' }
  /** The diagram as xdot, for the `lay-out` with this number. */
  | { type: 'laid-out'; layout: number; bytes: ArrayBuffer }
  /** `message` is for the user. */
  | { type: 'layout-failed'; layout: number; message: string };

/** What the extension may log about an open. An error's message stays out, because it may quote the diagram. */
export type OpenSummary =
  | { status: 'ready'; nodes: number; edges: number }
  | { status: 'needs-layout'; nodes: number; positioned: number }
  | { status: 'cancelled' }
  | { status: 'error'; line?: number; column?: number };

export type FromWebview =
  /** The page is listening. */
  | { type: 'ready' }
  /** The user asked for the current text. */
  | { type: 'reload' }
  /** The page wants the diagram. It numbers its requests. */
  | { type: 'lay-out'; layout: number }
  | { type: 'cancel-layout'; layout: number }
  | { type: 'result'; result: OpenSummary }
  /** The user put the on-screen controls somewhere else. */
  | { type: 'controls-moved'; corner: ControlsCorner }
  /** A failure after opening, such as a lost WebGL context, or one in the page itself. */
  | { type: 'failed'; message: string }
  /** The page's own content policy blocked something. */
  | { type: 'violation'; directive: string; blocked: string };
