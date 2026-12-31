// SPDX-License-Identifier: MIT
/**
 * The part of VS Code this extension uses, kept in memory. Tests act on `editor`
 * and read what the extension did. `test/vscode/` runs it in the real one.
 *
 * Use it with: vi.mock('vscode', async () => (await import('../test/helpers/fake-vscode.js')).vscode)
 */

export class Uri {
  private constructor(
    readonly scheme: string,
    readonly fsPath: string,
  ) {}
  static file = (path: string) => new Uri('file', path);
  with({ scheme }: { scheme: string }) {
    return new Uri(scheme, this.fsPath);
  }
  toString() {
    return `${this.scheme}://${this.fsPath}`;
  }
}

export class Range {
  constructor(
    readonly startLine: number,
    readonly start: number,
    readonly endLine: number,
    readonly end: number,
  ) {}
}

export class Diagnostic {
  source?: string;
  constructor(
    readonly range: Range,
    readonly message: string,
    readonly severity: number,
  ) {}
}

export class FakeDocument {
  version = 1;
  uri: Uri;
  constructor(
    readonly fileName: string,
    private text: string,
    readonly languageId = 'plantuml',
  ) {
    this.uri = Uri.file(fileName);
  }
  getText() {
    return this.text;
  }
  setText(text: string) {
    this.text = text;
    this.version++;
  }
  lineAt(line: number) {
    const text = this.text.split('\n')[line];
    return { text, firstNonWhitespaceCharacterIndex: text.length - text.trimStart().length };
  }
}

/** Like the real one, it throws if its page is used after closing. */
export class FakePanel {
  reveals = 0;
  /** Every page it showed, the newest last. */
  readonly pages: string[] = [];
  private disposed = false;
  private readonly onDispose: (() => void)[] = [];
  get webview() {
    if (this.disposed) throw new Error('Webview is disposed');
    const { pages } = this;
    return {
      cspSource: 'https://webview.test',
      set html(page: string) {
        pages.push(page);
      },
    };
  }
  onDidDispose(listener: () => void) {
    this.onDispose.push(listener);
  }
  reveal() {
    this.reveals++;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.onDispose.forEach((listener) => listener());
  }
}

/** What the user sees. */
class Editor {
  settings: Record<string, unknown> = {};
  panels: FakePanel[] = [];
  documents: FakeDocument[] = [];
  /** The marks of each file, by its URI. */
  readonly marks = new Map<string, Diagnostic[]>();
}

/** Replaced before each test by `resetEditor`. */
export let editor = new Editor();
export function resetEditor(): Editor {
  editor = new Editor();
  return editor;
}

function createDiagnosticCollection() {
  const { marks } = editor;
  return {
    set: (uri: Uri, items: Diagnostic[]) => marks.set(uri.toString(), items),
    delete: (uri: Uri) => marks.delete(uri.toString()),
    clear: () => marks.clear(),
    dispose: () => marks.clear(),
  };
}

const fullName = (section: string | undefined, key: string) =>
  section === undefined ? key : `${section}.${key}`;

export const vscode = {
  Uri,
  Range,
  Diagnostic,
  DiagnosticSeverity: { Error: 0 },
  ViewColumn: { Beside: -2 },
  languages: { createDiagnosticCollection },
  window: {
    createWebviewPanel() {
      const panel = new FakePanel();
      editor.panels.push(panel);
      return panel;
    },
  },
  workspace: {
    get textDocuments() {
      return editor.documents;
    },
    getConfiguration: (section?: string) => ({
      get: (key: string, fallback: unknown) => editor.settings[fullName(section, key)] ?? fallback,
    }),
  },
};
