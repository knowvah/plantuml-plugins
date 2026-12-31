// SPDX-License-Identifier: MIT
/**
 * Marks the errors of open PlantUML files in the editor. PlantUML inside
 * Markdown is not checked.
 */
import * as vscode from 'vscode';
import type { Problem } from './check.js';
import type { CheckService } from './check-service.js';
import { includeFolder } from './include-folder.js';
import { NewestWins } from './newest-wins.js';

export const LANGUAGE_ID = 'plantuml';
export const VALIDATION_SETTING = 'plantuml.validate.enabled';

/** Not the old side of a diff, which has a scheme of its own. */
const CHECKED_SCHEMES = ['file', 'untitled'];

function isChecked({ languageId, uri }: vscode.TextDocument): boolean {
  return languageId === LANGUAGE_ID && CHECKED_SCHEMES.includes(uri.scheme);
}

function isEnabled(): boolean {
  return vscode.workspace.getConfiguration().get<boolean>(VALIDATION_SETTING, true);
}

/** An error over the text of its line. */
function toDiagnostic(document: vscode.TextDocument, { line, message }: Problem): vscode.Diagnostic {
  const { text, firstNonWhitespaceCharacterIndex } = document.lineAt(line);
  const range = new vscode.Range(line, firstNonWhitespaceCharacterIndex, line, text.length);
  const diagnostic = new vscode.Diagnostic(range, message, vscode.DiagnosticSeverity.Error);
  diagnostic.source = LANGUAGE_ID;
  return diagnostic;
}

export class Diagnostics implements vscode.Disposable {
  private readonly marks = vscode.languages.createDiagnosticCollection(LANGUAGE_ID);
  private readonly checks = new NewestWins();

  constructor(
    private readonly checker: Pick<CheckService, 'check'>,
    private readonly log: Pick<vscode.LogOutputChannel, 'warn'>,
  ) {}

  /** Checks the document now. */
  opened(document: vscode.TextDocument): void {
    if (!isChecked(document) || !isEnabled()) return;
    this.checks.start(document.uri.toString(), (signal) => this.check(document, signal));
  }

  /** Checks the document once typing pauses. */
  changed(document: vscode.TextDocument): void {
    if (!isChecked(document) || !isEnabled()) return;
    this.checks.startSoon(document.uri.toString(), (signal) => this.check(document, signal));
  }

  /** Also called when a document changes to another language. */
  closed(document: vscode.TextDocument): void {
    this.checks.cancel(document.uri.toString());
    this.marks.delete(document.uri);
  }

  /** Brings the marks of all open documents in line with the setting. */
  settingChanged(): void {
    if (!isEnabled()) {
      this.checks.dispose();
      this.marks.clear();
      return;
    }
    vscode.workspace.textDocuments.forEach((document) => this.opened(document));
  }

  dispose(): void {
    this.checks.dispose();
    this.marks.dispose();
  }

  private async check(document: vscode.TextDocument, signal: AbortSignal): Promise<void> {
    const { version } = document;
    const started = Date.now();
    const answer = await this.checker.check(
      { source: document.getText(), basePath: includeFolder(document.uri) },
      signal,
    );
    // Newer text has its own check, now or once typing pauses.
    if (signal.aborted || document.version !== version) return;
    if (!answer.ok) {
      // Without the reason, which may quote the file.
      this.log.warn(`A check for errors failed after ${Date.now() - started} ms.`);
    }
    const problems = answer.ok ? answer.problems : [];
    this.marks.set(document.uri, problems.map((problem) => toDiagnostic(document, problem)));
  }
}
