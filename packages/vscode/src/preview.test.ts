/**
 * previewDocument is pure string assembly, but it is the last thing between a
 * failed render and an empty webview — so the error path gets the most tests.
 */
import { describe, expect, it } from 'vitest';
import { previewDocument } from './preview.js';

const CSP_SOURCE = 'vscode-resource://test';

describe('successful renders', () => {
  it('embeds the svg in a complete document', () => {
    const html = previewDocument({ ok: true, svg: '<svg id="d"></svg>' }, CSP_SOURCE);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<svg id="d"></svg>');
  });

  it('sets a restrictive content security policy', () => {
    const html = previewDocument({ ok: true, svg: '<svg/>' }, CSP_SOURCE);
    expect(html).toContain("default-src 'none'");
    expect(html).toContain(`style-src ${CSP_SOURCE}`);
  });

  it('uses editor theme variables so the preview follows the theme', () => {
    const html = previewDocument({ ok: true, svg: '<svg/>' }, CSP_SOURCE);
    expect(html).toContain('--vscode-editor-background');
  });
});

describe('failed renders are never blank (criterion 5)', () => {
  it('renders the message in an alert panel', () => {
    const html = previewDocument({ ok: false, message: 'it broke' }, CSP_SOURCE);
    expect(html).toContain('role="alert"');
    expect(html).toContain('it broke');
  });

  it('escapes the message rather than injecting it as markup', () => {
    const html = previewDocument(
      { ok: false, message: '<img src=x onerror=alert(1)>' },
      CSP_SOURCE,
    );
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
  });

  it('produces a non-empty body for a timeout', () => {
    const html = previewDocument(
      { ok: false, message: 'Rendering exceeded the 60000 ms timeout and was aborted.' },
      CSP_SOURCE,
    );
    expect(html).toContain('timeout');
    expect(html).toMatch(/<body>.+<\/body>/s);
  });
});
