// SPDX-License-Identifier: MIT
/** Decides when to offer the explorer. No `vscode` dependency; `explorer-commands.ts` shows the offer. */

/** A file gets one offer per session. */
export class ExplorerOffers {
  private readonly settled = new Set<string>();

  /** Whether to offer the explorer now, after the preview ran out of time. */
  forTimeout(file: string): boolean {
    if (this.settled.has(file)) return false;
    this.settled.add(file);
    return true;
  }

  /** The user found the explorer without an offer, so this file needs none. */
  opened(file: string): void {
    this.settled.add(file);
  }
}
