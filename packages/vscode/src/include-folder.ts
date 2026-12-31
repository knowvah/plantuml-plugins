// SPDX-License-Identifier: MIT
import { dirname } from 'node:path';
import type * as vscode from 'vscode';

/** Where a document's relative includes are read from, if it is on disk. */
export function includeFolder(uri: vscode.Uri): string | undefined {
  return uri.scheme === 'file' ? dirname(uri.fsPath) : undefined;
}
