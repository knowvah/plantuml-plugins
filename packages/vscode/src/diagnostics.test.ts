import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDocument, resetEditor } from '../test/helpers/fake-vscode.js';
import { Diagnostics, VALIDATION_SETTING } from './diagnostics.js';
import { EDIT_DELAY_MS } from './newest-wins.js';
import type { CheckRequest, CheckResponse } from './worker-request.js';

vi.mock('vscode', async () => (await import('../test/helpers/fake-vscode.js')).vscode);

const WRONG: CheckResponse = { ok: true, problems: [{ line: 1, message: 'Wrong' }] };
const RIGHT: CheckResponse = { ok: true, problems: [] };

interface Check {
  request: CheckRequest;
  signal: AbortSignal;
  answer(response: CheckResponse): Promise<void>;
}

/** Diagnostics with one file, whose checks the test answers. */
function setUp(languageId?: string) {
  const editor = resetEditor();
  const checks: Check[] = [];
  const check = (request: CheckRequest, signal?: AbortSignal) =>
    new Promise<CheckResponse>((resolve) => {
      const answer = async (response: CheckResponse) => {
        resolve(response);
        await vi.advanceTimersByTimeAsync(0);
      };
      checks.push({ request, signal: signal as AbortSignal, answer });
    });
  const warn = vi.fn();
  const diagnostics = new Diagnostics({ check }, { warn });
  const file = new FakeDocument('/work/a.puml', '@startuml\n  wrong\n@enduml', languageId);
  editor.documents.push(file);
  const document = file as unknown as vscode.TextDocument;
  const marks = () => editor.marks.get(file.uri.toString());
  return { editor, checks, warn, diagnostics, file, document, marks };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('Diagnostics', () => {
  it('checks a file when it opens, and marks the text of the line', async () => {
    const { checks, diagnostics, document, marks } = setUp();
    diagnostics.opened(document);
    expect(checks[0].request).toEqual({ source: '@startuml\n  wrong\n@enduml', basePath: '/work' });
    await checks[0].answer(WRONG);
    expect(marks()).toEqual([
      {
        range: { startLine: 1, start: 2, endLine: 1, end: 7 },
        message: 'Wrong',
        severity: 0,
        source: 'plantuml',
      },
    ]);
  });

  it('checks once typing pauses, and clears what was fixed', async () => {
    const { checks, diagnostics, file, document, marks } = setUp();
    diagnostics.opened(document);
    await checks[0].answer(WRONG);
    for (const text of ['1', '2', '3']) {
      file.setText(text);
      diagnostics.changed(document);
    }
    expect(checks).toHaveLength(1);
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(checks.map(({ request }) => request.source).slice(1)).toEqual(['3']);
    await checks[1].answer(RIGHT);
    expect(marks()).toEqual([]);
  });

  it('drops the answer for text that has changed since', async () => {
    const { checks, diagnostics, file, document, marks } = setUp();
    diagnostics.opened(document);
    file.setText('new');
    diagnostics.changed(document);
    await checks[0].answer(WRONG);
    expect(marks()).toBeUndefined();
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(checks[0].signal.aborted).toBe(true);
    await checks[1].answer(RIGHT);
    expect(marks()).toEqual([]);
  });

  it('clears the marks of a closed file, and ends its check', async () => {
    const { checks, diagnostics, document, marks } = setUp();
    diagnostics.opened(document);
    await checks[0].answer(WRONG);
    diagnostics.opened(document);
    diagnostics.closed(document);
    expect(marks()).toBeUndefined();
    expect(checks[1].signal.aborted).toBe(true);
    await checks[1].answer(WRONG);
    expect(marks()).toBeUndefined();
  });

  it('follows the setting without a reload', async () => {
    const { editor, checks, diagnostics, document, marks } = setUp();
    diagnostics.opened(document);
    await checks[0].answer(WRONG);
    editor.settings[VALIDATION_SETTING] = false;
    diagnostics.settingChanged();
    expect(marks()).toBeUndefined();
    diagnostics.opened(document);
    diagnostics.changed(document);
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(checks).toHaveLength(1);
    editor.settings[VALIDATION_SETTING] = true;
    diagnostics.settingChanged();
    await checks[1].answer(WRONG);
    expect(marks()).toHaveLength(1);
  });

  it('shows no marks for a check that fails, and logs how long it took, without its text', async () => {
    const { checks, warn, diagnostics, document, marks } = setUp();
    diagnostics.opened(document);
    vi.advanceTimersByTime(10_000);
    await checks[0].answer({ ok: false, message: 'secret text' });
    expect(marks()).toEqual([]);
    expect(warn.mock.calls).toEqual([['A check for errors failed after 10000 ms.']]);
  });

  it('does not log a check that was replaced', async () => {
    const { checks, warn, diagnostics, document } = setUp();
    diagnostics.opened(document);
    diagnostics.opened(document);
    await checks[0].answer({ ok: false, message: 'The request was ended.' });
    expect(warn).not.toHaveBeenCalled();
  });

  it('leaves other languages, and the old side of a diff, alone', () => {
    const markdown = setUp('markdown');
    markdown.diagnostics.opened(markdown.document);
    markdown.diagnostics.changed(markdown.document);
    const diff = setUp();
    diff.file.uri = diff.file.uri.with({ scheme: 'git' });
    diff.diagnostics.opened(diff.document);
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect([...markdown.checks, ...diff.checks]).toEqual([]);
  });

  it('removes everything when disposed', async () => {
    const { checks, diagnostics, document, marks } = setUp();
    diagnostics.opened(document);
    await checks[0].answer(WRONG);
    diagnostics.dispose();
    expect(marks()).toBeUndefined();
  });
});
