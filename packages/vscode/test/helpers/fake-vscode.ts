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
  static joinPath = (base: Uri, ...parts: string[]) => new Uri(base.scheme, [base.fsPath, ...parts].join('/'));
  get path() {
    return this.fsPath;
  }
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

class Disposable {
  constructor(readonly dispose: () => void) {}
  static from(...items: { dispose(): unknown }[]) {
    return new Disposable(() => items.forEach((item) => item.dispose()));
  }
}

class EventEmitter<T> {
  private readonly listeners = new Set<(value: T) => unknown>();
  readonly event = (listener: (value: T) => unknown) => {
    this.listeners.add(listener);
    return new Disposable(() => this.listeners.delete(listener));
  };
  fire(value: T) {
    this.listeners.forEach((listener) => listener(value));
  }
  dispose() {
    this.listeners.clear();
  }
}

/** Like the real one, it throws if its page is used after closing. */
export class FakePanel {
  reveals = 0;
  /** Whether it has the focus. */
  active = false;
  /** Everything sent to its page. */
  readonly posted: unknown[] = [];
  readonly received = new EventEmitter<unknown>();
  /** Every page it showed, the newest last. */
  readonly pages: string[] = [];
  private disposed = false;
  private readonly onDispose: (() => void)[] = [];
  constructor(
    readonly viewType = '',
    readonly title = '',
  ) {}
  get webview() {
    if (this.disposed) throw new Error('Webview is disposed');
    const { pages, posted, received } = this;
    return {
      asWebviewUri: (uri: Uri) => `https://webview.test${uri.fsPath}`,
      postMessage: async (message: unknown) => posted.push(message) > 0,
      onDidReceiveMessage: received.event,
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

interface TextEditor {
  document: FakeDocument;
  selection: { active: { line: number } };
}

/** What the user sees and does. */
class Editor {
  settings: Record<string, unknown> = {};
  panels: FakePanel[] = [];
  documents: FakeDocument[] = [];
  /** The editors on screen. The first has the focus. */
  shown: TextEditor[] = [];
  notices: string[] = [];
  /** The button pressed on the next notices. */
  answer: string | undefined;
  /** What each list offered. */
  lists: string[][] = [];
  /** Picks from a list by its place. Undefined closes the list. */
  pick: number | undefined;
  readonly commands = new Map<string, (...args: unknown[]) => unknown>();
  readonly state = new Map<string, unknown>();
  readonly changed = new EventEmitter<{ document: FakeDocument; contentChanges: unknown[] }>();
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

const notify = async (text: string) => {
  editor.notices.push(text);
  return editor.answer;
};

export function fakeContext() {
  const { state } = editor;
  return {
    extensionUri: Uri.file('/extension'),
    globalState: {
      get: (key: string) => state.get(key),
      update: async (key: string, value: unknown) => void state.set(key, value),
    },
  };
}

const fullName = (section: string | undefined, key: string) =>
  section === undefined ? key : `${section}.${key}`;

export const vscode = {
  Uri,
  Range,
  Diagnostic,
  DiagnosticSeverity: { Error: 0 },
  Disposable,
  EventEmitter,
  ViewColumn: { Active: -1, Beside: -2 },
  commands: {
    registerCommand(name: string, run: (...args: unknown[]) => unknown) {
      const { commands } = editor;
      commands.set(name, run);
      return new Disposable(() => commands.delete(name));
    },
  },
  languages: { createDiagnosticCollection },
  window: {
    get activeTextEditor() {
      return editor.shown.at(0);
    },
    get visibleTextEditors() {
      return editor.shown;
    },
    showInformationMessage: notify,
    showErrorMessage: notify,
    async showQuickPick<T extends { label: string }>(items: T[]) {
      editor.lists.push(items.map(({ label }) => label));
      return editor.pick === undefined ? undefined : items[editor.pick];
    },
    createWebviewPanel(viewType: string, title: string) {
      const panel = new FakePanel(viewType, title);
      editor.panels.push(panel);
      return panel;
    },
  },
  workspace: {
    get textDocuments() {
      return editor.documents;
    },
    onDidChangeTextDocument: (listener: () => void) => editor.changed.event(listener),
    async openTextDocument(uri: Uri) {
      const document = editor.documents.find((open) => open.uri.toString() === uri.toString());
      if (document === undefined) throw new Error('No such file');
      return document;
    },
    getConfiguration: (section?: string) => ({
      get: (key: string, fallback: unknown) => editor.settings[fullName(section, key)] ?? fallback,
    }),
  },
};
