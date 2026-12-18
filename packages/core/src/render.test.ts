/**
 * Tests for the Node build-time render path.
 *
 * These are the regression tests behind "no diagram fails silently". The engine
 * reports every case below as a *success*, so each `expect` here is the only
 * thing standing between a broken diagram and a reader's page.
 *
 * Assertions are structural — element presence, text content, array length —
 * never pixel geometry: Node and the browser measure text with different
 * measurers, so the same source renders at different sizes in each (D1).
 */
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { isEmptySvg, isWelcomeSvg } from './shared.js';
import {
  EAGER_BUNDLE_NAMES,
  PlantUmlRenderError,
  renderPlantUmlHtml,
  renderPlantUmlSvg,
  resolveConfig,
} from './render.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const SYNTAX_ERROR = '@startuml\nclazz Foo {\n@enduml';
const UNCLOSED = '@startuml\nA -> B';
const TWO_BLOCKS = '@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml';
const C4 = [
  '@startuml',
  '!include <C4/C4_Context.puml>',
  'Person(user, "User", "a person")',
  'System(sys, "System", "a system")',
  'Rel(user, sys, "uses")',
  '@enduml',
].join('\n');

/** Text content of every `<text>` node, which is what we assert on instead of size. */
function svgTexts(svg: string): string[] {
  return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
}

describe('resolveConfig', () => {
  it('supplies the D7 defaults', () => {
    expect(resolveConfig()).toEqual({
      renderLanguage: 'plantuml',
      aliases: ['puml', 'uml'],
      mode: 'build',
      theme: 'default',
      wrapperClass: 'plantuml-diagram',
      onError: 'panel',
    });
  });

  it('lets caller options win', () => {
    const cfg = resolveConfig({ theme: 'dark', onError: 'throw', timeout: 5000 });
    expect(cfg.theme).toBe('dark');
    expect(cfg.onError).toBe('throw');
    expect(cfg.timeout).toBe(5000);
  });

  it('ignores explicit undefined rather than letting it erase a default', () => {
    expect(resolveConfig({ theme: undefined }).theme).toBe('default');
  });

  it('does not share its aliases array between calls', () => {
    const first = resolveConfig();
    first.aliases.push('mutated');
    expect(resolveConfig().aliases).toEqual(['puml', 'uml']);
  });
});

describe('renderPlantUmlHtml — success', () => {
  it('emits an inline svg with no xml prolog, inside the wrapper div', async () => {
    const html = await renderPlantUmlHtml(GOOD);
    expect(html).toContain('<div class="plantuml-diagram">');
    expect(html).toContain('<svg');
    expect(html).not.toContain('<?xml');
    expect(html).not.toContain('<!DOCTYPE');
  });

  it('honors a custom wrapper class', async () => {
    const html = await renderPlantUmlHtml(GOOD, { wrapperClass: 'my-cls' });
    expect(html).toContain('<div class="my-cls">');
  });

  it('renders a theme without changing the diagram content', async () => {
    const [dark] = await renderPlantUmlSvg(GOOD, { theme: 'dark' });
    expect(svgTexts(dark)).toEqual(expect.arrayContaining(['A', 'B']));
  });
});

describe('renderPlantUmlSvg — auto-wrap (criterion 2)', () => {
  it('renders bare source as a real diagram, not the welcome placeholder', async () => {
    const [svg] = await renderPlantUmlSvg('A -> B');
    expect(isWelcomeSvg(svg)).toBe(false);
    expect(isEmptySvg(svg)).toBe(false);
    expect(svgTexts(svg)).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('leaves a non-UML diagram type alone', async () => {
    const [svg] = await renderPlantUmlSvg('@startjson\n{"a": 1}\n@endjson');
    expect(isWelcomeSvg(svg)).toBe(false);
    expect(isEmptySvg(svg)).toBe(false);
  });
});

describe('renderPlantUmlSvg — stdlib includes (criterion 3)', () => {
  it('resolves C4 from the eager bundles', async () => {
    const [svg] = await renderPlantUmlSvg(C4);
    expect(isWelcomeSvg(svg)).toBe(false);
    expect(svgTexts(svg)).toEqual(expect.arrayContaining(['User', 'System']));
  });

  it('registers all six eager bundles', () => {
    expect(EAGER_BUNDLE_NAMES).toEqual([
      'c4',
      'archimate',
      'cloudinsight',
      'cloudogu',
      'bootstrap',
      'bootstrap1.13.1',
    ]);
  });

  it('rejects an unbundled stdlib name, naming the include', async () => {
    await expect(
      renderPlantUmlSvg('@startuml\n!include <nosuch/x.puml>\n@enduml'),
    ).rejects.toThrow(/!include <nosuch\/x\.puml>.*not bundled/s);
  });

  it('is case-insensitive about the bundle name', async () => {
    // Same diagram as above, but `<c4/…>` rather than `<C4/…>`. It needs a body:
    // C4_Context.puml only defines macros, so an include-only diagram is
    // legitimately empty and would trip the 0x0 detector on its own merits.
    const [svg] = await renderPlantUmlSvg(C4.replace('<C4/', '<c4/'));
    expect(svgTexts(svg)).toEqual(expect.arrayContaining(['User', 'System']));
  });
});

describe('renderPlantUmlSvg — relative includes', () => {
  const dirs: string[] = [];
  afterAll(() => void dirs);

  it('resolves a relative include against basePath', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'puml-core-'));
    dirs.push(dir);
    await writeFile(join(dir, 'shared.puml'), 'A -> B : from the include\n');
    const [svg] = await renderPlantUmlSvg(
      '@startuml\n!include shared.puml\n@enduml',
      { basePath: dir },
    );
    expect(svgTexts(svg)).toEqual(expect.arrayContaining(['from the include']));
  });

  it('resolves a nested include against the folder of the including file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'puml-core-'));
    dirs.push(dir);
    await mkdir(join(dir, 'lib'));
    await writeFile(join(dir, 'lib', 'outer.puml'), '!include inner.puml\n');
    await writeFile(join(dir, 'lib', 'inner.puml'), 'A -> B : from the nested include\n');
    const [svg] = await renderPlantUmlSvg(
      '@startuml\n!include lib/outer.puml\n@enduml',
      { basePath: dir },
    );
    expect(svgTexts(svg)).toEqual(expect.arrayContaining(['from the nested include']));
  });

  it('rejects a relative include when no basePath was supplied', async () => {
    await expect(
      renderPlantUmlSvg('@startuml\n!include shared.puml\n@enduml'),
    ).rejects.toThrow(/relative include, but no basePath/);
  });

  it('surfaces a missing include file rather than rendering a wrong diagram', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'puml-core-'));
    dirs.push(dir);
    await expect(
      renderPlantUmlSvg('@startuml\n!include absent.puml\n@enduml', { basePath: dir }),
    ).rejects.toThrow();
  });
});

describe('error contract (criterion 4)', () => {
  it('renders an error panel for a syntax error when onError is panel', async () => {
    const html = await renderPlantUmlHtml(SYNTAX_ERROR, { onError: 'panel' });
    expect(html).toContain('plantuml-diagram-error');
    expect(html).toMatch(/syntax error/i);
    // The engine's own words, not a generic message of ours.
    expect(html).toMatch(/Syntax Error\? \(Assumed diagram type: sequence\)/);
    expect(html).not.toContain('<svg');
  });

  it('panel is the default', async () => {
    expect(await renderPlantUmlHtml(SYNTAX_ERROR)).toContain('plantuml-diagram-error');
  });

  it('rejects for a syntax error when onError is throw', async () => {
    await expect(
      renderPlantUmlHtml(SYNTAX_ERROR, { onError: 'throw' }),
    ).rejects.toBeInstanceOf(PlantUmlRenderError);
  });

  it('rejects an unclosed block when onError is throw', async () => {
    await expect(
      renderPlantUmlHtml(UNCLOSED, { onError: 'throw' }),
    ).rejects.toThrow('the source contained no diagram.');
  });

  it('escapes the source it echoes into the panel', async () => {
    const html = await renderPlantUmlHtml('@startuml\nclazz <b>x</b> {\n@enduml');
    expect(html).toContain('&lt;b&gt;');
    expect(html).not.toContain('<b>');
  });

  it('carries the offending source on the thrown error', async () => {
    await expect(
      renderPlantUmlSvg(SYNTAX_ERROR).catch((e: PlantUmlRenderError) => e.source),
    ).resolves.toBe(SYNTAX_ERROR);
  });

  it('never lets a 0x0 or welcome svg reach the caller', async () => {
    await expect(renderPlantUmlSvg(SYNTAX_ERROR)).rejects.toThrow();
  });
});

describe('multi-block fences (criterion 5, D8)', () => {
  it('returns one svg per @startuml block', async () => {
    await expect(renderPlantUmlSvg(TWO_BLOCKS)).resolves.toHaveLength(2);
  });

  it('emits every block as its own wrapper div', async () => {
    const html = await renderPlantUmlHtml(TWO_BLOCKS);
    expect(html.match(/<div class="plantuml-diagram">/g)).toHaveLength(2);
  });

  it('renders the second block, not just the first', async () => {
    const [, second] = await renderPlantUmlSvg(TWO_BLOCKS);
    expect(svgTexts(second)).toEqual(expect.arrayContaining(['C', 'D']));
  });
});

describe('timeout child process (D9)', () => {
  it('renders through the worker and matches in-process output structurally', async () => {
    const [child] = await renderPlantUmlSvg(GOOD, { timeout: 30_000 });
    expect(child).toContain('<svg');
    expect(svgTexts(child)).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('resolves stdlib includes in the worker too', async () => {
    const [svg] = await renderPlantUmlSvg(C4, { timeout: 30_000 });
    expect(svgTexts(svg)).toEqual(expect.arrayContaining(['User', 'System']));
  });

  it('aborts to an error panel instead of hanging when the timeout is unreachable', async () => {
    const html = await renderPlantUmlHtml(GOOD, { timeout: 1 });
    expect(html).toContain('plantuml-diagram-error');
    expect(html).toMatch(/timeout|worker process/);
  });

  it('still detects a syntax error rendered in the worker', async () => {
    await expect(
      renderPlantUmlSvg(SYNTAX_ERROR, { timeout: 30_000 }),
    ).rejects.toThrow(/syntax error/);
  });
});
