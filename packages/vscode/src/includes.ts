// SPDX-License-Identifier: MIT
/**
 * Finds what a diagram's `!include` names, without waiting: the libraries built
 * into the extension, and files on disk. No `vscode` dependency.
 */
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { IncludeLookup } from '@knowvah/plantuml-core/browser';
import { stdlibStore } from '@knowvah/plantuml-engine';
import * as bundles from '@knowvah/plantuml-stdlib';

const LIBRARIES = stdlibStore(...Object.values(bundles));
const LIBRARY_NAMES = Object.values(bundles)
  .map(({ name }) => name)
  .filter((name) => !name.startsWith('bootstrap1'))
  .sort((a, b) => a.localeCompare(b))
  .join(', ');

/** Reading blocks the editor, so an include may not be larger than this. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const URL_START = /^[a-z][a-z\d+.-]+:\/\//i;

function readFile(path: string): string | undefined {
  // Not a folder or a device, which could block forever.
  const stats = statSync(path, { throwIfNoEntry: false });
  if (!stats?.isFile() || stats.size > MAX_FILE_BYTES) return undefined;
  return readFileSync(path, 'utf8');
}

export class Includes implements IncludeLookup {
  /** The last include asked for, if it was not found. The render stops there. */
  private missing: string | undefined;

  /** @param basePath - the folder of the document, if it is on disk. */
  constructor(private readonly basePath: string | undefined) {}

  get(path: string): string | undefined {
    return this.found(path, this.readLocal(path));
  }

  has(path: string): boolean {
    return this.readLocal(path) !== undefined;
  }

  getPumlResource(name: string): string | undefined {
    return this.found(`<${name}>`, LIBRARIES.getPumlResource(name));
  }

  /** What to tell the user about an include that was not found. */
  problem(): string | undefined {
    const path = this.missing;
    if (path === undefined) return undefined;
    if (path.startsWith('<')) {
      return `!include ${path} is not in the built-in libraries: ${LIBRARY_NAMES}.`;
    }
    if (URL_START.test(path)) return `!include ${path} is a web address, which is not supported.`;
    const hint = 'If this line is only text, do not start it with !include.';
    if (this.basePath === undefined) {
      return `!include ${path} needs this document to be saved to a folder first. ${hint}`;
    }
    return `!include ${path} was not found in ${this.basePath}. ${hint}`;
  }

  private found(path: string, text: string | undefined): string | undefined {
    this.missing = text === undefined ? path : undefined;
    return text;
  }

  private readLocal(path: string): string | undefined {
    if (this.basePath === undefined || path.startsWith('<') || URL_START.test(path)) return undefined;
    try {
      return readFile(resolve(this.basePath, path));
    } catch {
      // Unreadable, such as without permission. Reported as not found.
      return undefined;
    }
  }
}
