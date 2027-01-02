/**
 * Tests for the client-side render path.
 *
 * Same guarantee as render.test.ts, harder to keep: the sync engine cannot
 * fetch, so an `!include` here fails as PlantUML's welcome placeholder rather
 * than as an error. Criteria 3–5 are the regression tests for that.
 *
 * Assertions are structural, never pixel geometry (D1).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadElk, renderDiagram, renderDiagramXdot } from './browser.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const SYNTAX_ERROR = '@startuml\nclazz Foo {\n@enduml';
const TWO_BLOCKS = '@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml';

function svgTexts(svg: string): string[] {
  return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
}

describe('browser bundle purity', () => {
  it.each(['browser.ts', 'element.ts'])('%s imports no node: builtin', (file) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    expect(src).not.toMatch(/from ['"]node:/);
    expect(src).not.toMatch(/import\(['"]node:/);
  });
});

describe('renderDiagram — success', () => {
  it('returns inline svg with no xml prolog', () => {
    const out = renderDiagram(GOOD);
    expect(out.startsWith('<svg')).toBe(true);
    expect(out).not.toContain('<?xml');
  });

  it('renders the diagram content', () => {
    expect(svgTexts(renderDiagram(GOOD))).toEqual(
      expect.arrayContaining(['A', 'B']),
    );
  });

  it('auto-wraps bare source instead of returning the welcome placeholder', () => {
    const out = renderDiagram('A -> B');
    expect(out).not.toContain('Welcome to PlantUML!');
    expect(svgTexts(out)).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('renders non-UML diagram types unchanged', () => {
    const out = renderDiagram('@startjson\n{"a": 1}\n@endjson');
    expect(out.startsWith('<svg')).toBe(true);
    expect(out).not.toContain('Welcome to PlantUML!');
  });

  it('accepts a theme', () => {
    expect(svgTexts(renderDiagram(GOOD, { theme: 'dark' }))).toEqual(
      expect.arrayContaining(['A', 'B']),
    );
  });
});

describe('renderDiagram — syntax errors (criterion 3)', () => {
  it('returns an error panel carrying the parser complaint, not a diagram', () => {
    const out = renderDiagram(SYNTAX_ERROR);
    expect(out).toContain('plantuml-diagram-error');
    expect(out).toMatch(/syntax error/i);
    // The engine's own words, not a generic message of ours.
    expect(out).toMatch(/Syntax Error\? \(Assumed diagram type: sequence\)/);
    expect(out).not.toContain('<svg');
  });

  it('returns an error panel for a block that is never closed', () => {
    const out = renderDiagram('@startuml\nA -> B');
    expect(out).toContain('plantuml-diagram-error');
    expect(out).toContain('PlantUML found no diagram: @startuml without @enduml');
    expect(out).not.toContain('<svg');
  });

  it('echoes the offending source, escaped', () => {
    const out = renderDiagram('@startuml\nclazz <b>x</b> {\n@enduml');
    expect(out).toContain('&lt;b&gt;');
    expect(out).not.toContain('<b>');
  });

  it('honors a custom wrapper class on the panel', () => {
    expect(renderDiagram(SYNTAX_ERROR, { wrapperClass: 'my-cls' })).toContain(
      'my-cls-error',
    );
  });

  it('never throws', () => {
    expect(() => renderDiagram('!!!! @@@ ####')).not.toThrow();
  });
});

/** A diagram that asks for the ELK layout. */
const elk = (...lines: string[]): string =>
  ['@startuml', '!pragma layout elk', ...lines, '@enduml'].join('\n');

describe('renderDiagram — the ELK layout', () => {
  it.each([
    ['a component diagram', elk('[a] --> [b]')],
    ['a class diagram', elk('class A', 'A --> B')],
    ['a diagram whose own text has the word error', elk('[Error handler] --> [b]')],
  ])('says that ELK is the reason for %s', (_, source) => {
    const out = renderDiagram(source);
    expect(out).toContain('plantuml-diagram-error');
    expect(out).toContain(
      '<strong>PlantUML error:</strong> the diagram uses the ELK layout, which is not loaded. ' +
        'Remove &quot;!pragma layout elk&quot;, or load ELK: ' +
        'https://github.com/knowvah/plantuml-plugins/tree/main/packages/core#elk-layout<pre>',
    );
  });

  it('links to a section that the README has', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    expect(readme).toMatch(/^## ELK layout$/m);
  });

  it.each([
    ['a component diagram', elk('[a] --> [b]'), ['a', 'b']],
    ['a class diagram', elk('class A', 'A --> B'), ['A', 'B']],
  ])('draws %s when ELK is passed in', async (_, source, names) => {
    const out = renderDiagram(source, { elk: await loadElk() });
    expect(out.startsWith('<svg')).toBe(true);
    expect(svgTexts(out)).toEqual(expect.arrayContaining(names));
  });

  it('draws a diagram without the pragma the same with ELK as without', async () => {
    expect(renderDiagram(GOOD, { elk: await loadElk() })).toBe(renderDiagram(GOOD));
  });

  it('draws a type that ignores the pragma', () => {
    expect(svgTexts(renderDiagram(elk('A -> B')))).toEqual(expect.arrayContaining(['A', 'B']));
  });
});

describe('renderDiagram — includes (criterion 4)', () => {
  const C4 = '@startuml\n!include <C4/C4_Context.puml>\nPerson(u,"U","d")\n@enduml';

  it('refuses a stdlib include with no store, naming the include path', () => {
    const out = renderDiagram(C4);
    expect(out).toContain('plantuml-diagram-error');
    expect(out).toContain('&lt;C4/C4_Context.puml&gt;');
    expect(out).not.toContain('Welcome to PlantUML!');
    expect(out).not.toContain('<svg');
  });

  it('names a relative include too', () => {
    const out = renderDiagram('@startuml\n!include shared.puml\nA -> B\n@enduml');
    expect(out).toContain('shared.puml');
    expect(out).toContain('cannot fetch');
  });

  it('names an include the store does not carry', () => {
    const out = renderDiagram('@startuml\n!include a.puml\nA -> B\n@enduml', {
      includeStore: { 'b.puml': 'A -> B' },
    });
    expect(out).toContain('a.puml');
    expect(out).toContain('not present in the supplied includeStore');
  });

  it('renders when the store carries the include, keyed as written', () => {
    const out = renderDiagram('@startuml\n!include shared.puml\n@enduml', {
      includeStore: { 'shared.puml': 'A -> B : from the store' },
    });
    expect(out.startsWith('<svg')).toBe(true);
    expect(svgTexts(out)).toEqual(
      expect.arrayContaining(['from the store']),
    );
  });

  it('resolves the bracketed stdlib form from a store', () => {
    const out = renderDiagram('@startuml\n!include <x/y.puml>\n@enduml', {
      includeStore: { '<x/y.puml>': 'A -> B : bundled' },
    });
    expect(svgTexts(out)).toEqual(expect.arrayContaining(['bundled']));
  });
});

describe('renderDiagram — includes from a lookup', () => {
  const lookup = (files: Record<string, string>) => ({
    get: (path: string) => files[path],
    has: (path: string) => path in files,
    getPumlResource: (name: string) => (name === 'lib/thing' ? 'A -> B : from a bundle' : undefined),
  });

  it('asks for nested includes as it meets them', () => {
    const includeStore = lookup({ 'a.puml': '!include sub/b.puml', 'sub/b.puml': 'A -> B : nested' });
    const out = renderDiagram('@startuml\n!include a.puml\n@enduml', { includeStore });
    expect(svgTexts(out)).toEqual(expect.arrayContaining(['nested']));
  });

  it('asks for a bundle by its name', () => {
    const out = renderDiagram('@startuml\n!include <lib/thing>\n@enduml', { includeStore: lookup({}) });
    expect(svgTexts(out)).toEqual(expect.arrayContaining(['from a bundle']));
  });

  it('returns an error panel when the lookup has no such file', () => {
    const out = renderDiagram('@startuml\n!include no.puml\n@enduml', { includeStore: lookup({}) });
    expect(out).toContain('plantuml-diagram-error');
    expect(out).not.toContain('<svg');
  });
});

describe('renderDiagram — multi-block (criterion 5, D8)', () => {
  it('renders the first block', () => {
    expect(svgTexts(renderDiagram(TWO_BLOCKS))).toEqual(
      expect.arrayContaining(['A', 'B']),
    );
  });

  it('notes that the remaining blocks were skipped', () => {
    const out = renderDiagram(TWO_BLOCKS);
    expect(out).toContain('plantuml-diagram-note');
    expect(out).toContain('Showing the first of 2 diagrams');
    expect(out).toContain('1 more was skipped');
  });

  it('pluralizes correctly for three blocks', () => {
    const three = `${TWO_BLOCKS}\n@startuml\nE -> F\n@enduml`;
    expect(renderDiagram(three)).toContain('2 more were skipped');
  });

  it('adds no note for a single block', () => {
    expect(renderDiagram(GOOD)).not.toContain('-note');
  });

  it('adds no note for auto-wrapped bare source', () => {
    expect(renderDiagram('A -> B')).not.toContain('-note');
  });
});

describe('renderDiagramXdot', () => {
  const COMPONENTS = '@startuml\n[one] --> [two]\n@enduml';
  const MISSING = '@startuml\n\n!include a.puml\nA -> B\n@enduml';

  it('gives one graph with the nodes of the diagram', () => {
    const [graph, ...rest] = renderDiagramXdot(COMPONENTS);
    expect(rest).toEqual([]);
    expect(graph).toMatchObject({ kind: 'graph', nodes: 2, edges: 1 });
    const { xdot } = graph as { xdot: string };
    expect(xdot).toContain('label="one"');
    expect(xdot).toContain('label="two"');
  });

  it.each([
    ['bare source', 'A -> B\nnot valid (', 2],
    ['bare source with an error on its first line', 'not valid (\nA -> B', 1],
    ['a block', '@startuml\nA -> B\nnot valid (\n@enduml', 3],
    ['a block after blank lines', '\n\n@startuml\nnot valid (\n@enduml', 4],
    ['a block with CRLF', '@startuml\r\nA -> B\r\nnot valid (\r\n@enduml', 3],
  ])('counts the line of an error in %s as the author does', (_, source, line) => {
    expect(renderDiagramXdot(source)).toEqual([
      { kind: 'error', reason: 'source', message: 'Syntax Error?', line },
    ]);
  });

  it('gives the graph of an ELK diagram when ELK is passed in', async () => {
    const source = elk('[one] --> [two]');
    expect(renderDiagramXdot(source, { elk: await loadElk() })).toMatchObject([
      { kind: 'graph', nodes: 2, edges: 1 },
    ]);
    expect(renderDiagramXdot(source)).toMatchObject([{ kind: 'error', reason: 'internal' }]);
  });

  it('gives one graph per page', () => {
    const pages = renderDiagramXdot('@startuml\nA -> B\nnewpage\nB -> C\n@enduml');
    expect(pages.map(({ kind }) => kind)).toEqual(['graph', 'graph']);
  });

  it('names a type that is not drawn as a graph', () => {
    expect(renderDiagramXdot('@startgantt\n[a] lasts 2 days\n@endgantt')).toEqual([
      { kind: 'unsupported', diagramType: 'gantt' },
    ]);
  });

  it('reports an error in such a type', () => {
    expect(renderDiagramXdot('@startgantt\n[a] lasts 2 days\nnot valid (\n@endgantt')).toEqual([
      { kind: 'error', reason: 'source', message: 'Syntax Error?', line: 3 },
    ]);
  });

  it.each([
    ['no store', {}],
    ['a store without the file', { includeStore: { 'b.puml': 'A -> B' } }],
  ])('refuses an include with %s, in the words of renderDiagram', (_, options) => {
    const [result] = renderDiagramXdot(MISSING, options);
    expect(result).toMatchObject({ kind: 'error', reason: 'include', line: 3 });
    expect(renderDiagram(MISSING, options)).toContain((result as { message: string }).message);
  });

  it('counts the line of a refused include in bare source as the author does', () => {
    expect(renderDiagramXdot('A -> B\n!include a.puml')).toMatchObject([
      { kind: 'error', reason: 'include', line: 2 },
    ]);
  });

  it('reports an include that a lookup does not find', () => {
    const includeStore = { get: () => undefined, has: () => false };
    expect(renderDiagramXdot(MISSING, { includeStore })).toMatchObject([
      { kind: 'error', reason: 'include', line: 3 },
    ]);
  });

  it('draws what the store holds', () => {
    const includeStore = { 'a.puml': 'A -> C' };
    expect(renderDiagramXdot(MISSING, { includeStore })).toMatchObject([{ kind: 'graph', nodes: 3 }]);
  });

  it('reports a lookup that throws, and does not throw itself', () => {
    const fail = (): never => {
      throw new Error('disk on fire');
    };
    const [result] = renderDiagramXdot(MISSING, { includeStore: { get: fail, has: fail } });
    expect(result.kind).toBe('error');
  });

  it.each(['!!!! @@@ ####', '@start', '@startuml'])('gives an error for %j', (source) => {
    expect(renderDiagramXdot(source)).toMatchObject([{ kind: 'error', reason: 'source', line: 1 }]);
  });

  it('gives an empty graph for an empty source', () => {
    expect(renderDiagramXdot('')).toMatchObject([{ kind: 'graph', nodes: 0, edges: 0 }]);
  });
});
