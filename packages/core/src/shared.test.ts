/**
 * Tests for the pure helpers in shared.ts.
 *
 * ENGINE_EMPTY_SVG and ENGINE_WELCOME_SVG are verbatim @knowvah/plantuml-ts
 * output, captured once and committed. They are not hand-written: an invented
 * fixture would test the regex against itself, and these two shapes are the
 * whole reason the detectors exist. The final describe block re-derives both
 * from the live engine, so a silent change in engine output fails here rather
 * than surfacing as a blank diagram on someone's page.
 */
import { describe, expect, it } from 'vitest';
import { renderSync } from '@knowvah/plantuml-ts';
import {
  DEFAULT_ALIASES,
  DEFAULT_RENDER_LANGUAGE,
  DEFAULT_WRAPPER_CLASS,
  ensureStartDirective,
  errorPanelHtml,
  escapeHtml,
  isEmptySvg,
  isWelcomeSvg,
  parseFenceInfo,
  toInlineSvg,
} from './shared.js';

/** renderSync('@startuml\nclazz Foo {\n@enduml') — a syntax error inside a valid block. */
const ENGINE_EMPTY_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" version=\"1.1\" data-diagram-type=\"CLASS\" style=\"width:0px;height:0px;background:#FFFFFF;\" width=\"0px\" height=\"0px\" viewBox=\"0 0 0 0\" zoomAndPan=\"magnify\" preserveAspectRatio=\"none\" contentStyleType=\"text/css\"><?plantuml $version$?><defs></defs><g></g></svg>";

/** renderSync('A -> B') — bare source, no @start directive. */
const ENGINE_WELCOME_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"422.5999999999999\" height=\"207.85920000000002\" viewBox=\"0 0 422.5999999999999 207.85920000000002\"><defs><marker id=\"arrow-sync\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-sync-back\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto-start-reverse\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-async\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-reply\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-replyAsync\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-extension\" markerWidth=\"12\" markerHeight=\"10\" refX=\"11\" refY=\"5\" orient=\"auto\"><polygon points=\"0 0, 11 5, 0 10\" fill=\"#FFFFFF\" stroke=\"#000000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-implementation\" markerWidth=\"12\" markerHeight=\"10\" refX=\"11\" refY=\"5\" orient=\"auto\"><polygon points=\"0 0, 11 5, 0 10\" fill=\"#FFFFFF\" stroke=\"#000000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-composition\" markerWidth=\"12\" markerHeight=\"8\" refX=\"11\" refY=\"4\" orient=\"auto\"><polygon points=\"0 4, 5 0, 11 4, 5 8\" fill=\"#000000\"/></marker><marker id=\"arrow-aggregation\" markerWidth=\"12\" markerHeight=\"8\" refX=\"11\" refY=\"4\" orient=\"auto\"><polygon points=\"0 4, 5 0, 11 4, 5 8\" fill=\"#FFFFFF\" stroke=\"#000000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-dependency\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-lost\" markerWidth=\"8\" markerHeight=\"8\" refX=\"4\" refY=\"4\" orient=\"auto\"><circle cx=\"4\" cy=\"4\" r=\"3\" fill=\"#000000\"/></marker><marker id=\"arrow-found\" markerWidth=\"8\" markerHeight=\"8\" refX=\"4\" refY=\"4\" orient=\"auto\"><circle cx=\"4\" cy=\"4\" r=\"3\" fill=\"none\" stroke=\"#000000\" stroke-width=\"1.5\"/></marker></defs><rect width=\"422.5999999999999\" height=\"207.85920000000002\" fill=\"#FFFFFF\"/><rect x=\"0\" y=\"0\" width=\"422.5999999999999\" height=\"207.85920000000002\" fill=\"#FFFFFF\" stroke=\"#FFFFFF\"/><text x=\"5\" y=\"16.601599999999998\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"bold\" font-style=\"normal\" fill=\"#000000\">Welcome to PlantUML!</text><text x=\"5\" y=\"30.7344\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\"> </text><text x=\"5\" y=\"44.8672\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\">You can start with a simple UML Diagram like:</text><text x=\"5\" y=\"58.99999999999999\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\"> </text><text x=\"5\" y=\"73.1328\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\">Bob-&gt;Alice: Hello</text><text x=\"5\" y=\"87.2656\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\"> </text><text x=\"5\" y=\"101.39840000000001\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\">Or</text><text x=\"5\" y=\"115.53120000000001\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\"> </text><text x=\"5\" y=\"129.66400000000002\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\">class Example</text><text x=\"5\" y=\"143.7968\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\"> </text><text x=\"5\" y=\"157.9296\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\">You will find more information about PlantUML syntax on </text><text x=\"310.19999999999993\" y=\"157.9296\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\" text-decoration=\"underline\">https://plantuml.com</text><text x=\"5\" y=\"172.0624\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\"> </text><text x=\"5\" y=\"186.1952\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\">(Details by typing </text><text x=\"100.50000000000001\" y=\"186.1952\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\">license</text><text x=\"138\" y=\"186.1952\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\"> keyword)</text><text x=\"5\" y=\"200.328\" font-family=\"sans-serif\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000000\"> </text></svg>";

/** renderSync('@startuml\nA -> B\n@enduml') — the diagram that should reach a page. */
const GOOD_SOURCE = '@startuml\nA -> B\n@enduml';

describe('parseFenceInfo', () => {
  it('parses language, theme and mode from a full info-string', () => {
    expect(parseFenceInfo('plantuml theme=dark client')).toEqual({
      lang: 'plantuml',
      theme: 'dark',
      mode: 'client',
      noRender: false,
    });
  });

  it('returns the bare language with no flags', () => {
    expect(parseFenceInfo('puml')).toEqual({
      lang: 'puml',
      theme: undefined,
      mode: undefined,
      noRender: false,
    });
  });

  it('detects no-render', () => {
    expect(parseFenceInfo('plantuml no-render').noRender).toBe(true);
  });

  it('prefers client over build when both appear', () => {
    expect(parseFenceInfo('plantuml build client').mode).toBe('client');
  });

  it('reads build mode', () => {
    expect(parseFenceInfo('plantuml build').mode).toBe('build');
  });

  it('accepts quoted and mixed-case theme values', () => {
    expect(parseFenceInfo('plantuml theme="Sketchy"').theme).toBe('sketchy');
    expect(parseFenceInfo("plantuml theme='MONOCHROME'").theme).toBe('monochrome');
  });

  it('ignores an unknown theme rather than passing it through', () => {
    expect(parseFenceInfo('plantuml theme=neon').theme).toBeUndefined();
  });

  it('ignores surrounding whitespace', () => {
    expect(parseFenceInfo('   uml   theme=dark  ')).toEqual({
      lang: 'uml',
      theme: 'dark',
      mode: undefined,
      noRender: false,
    });
  });

  it('has no engine= option — PlantUML has no layout-engine analogue', () => {
    expect(parseFenceInfo('plantuml engine=neato')).toEqual({
      lang: 'plantuml',
      theme: undefined,
      mode: undefined,
      noRender: false,
    });
  });
});

describe('escapeHtml', () => {
  it('escapes every HTML-significant character', () => {
    expect(escapeHtml('<a href="x">A & B\'s</a>')).toBe(
      '&lt;a href=&quot;x&quot;&gt;A &amp; B&#39;s&lt;/a&gt;',
    );
  });

  it('escapes the > in an arrow, so fence source is never re-parsed as markup', () => {
    expect(escapeHtml('Alice -> Bob')).toBe('Alice -&gt; Bob');
  });

  it('leaves text with no significant characters untouched', () => {
    expect(escapeHtml('Alice and Bob')).toBe('Alice and Bob');
  });
});

describe('toInlineSvg', () => {
  it('strips an XML prolog and doctype ahead of the root element', () => {
    const doc = '<?xml version="1.0"?>\n<!DOCTYPE svg>\n<svg><g/></svg>';
    expect(toInlineSvg(doc)).toBe('<svg><g/></svg>');
  });

  it('returns a bare svg document unchanged', () => {
    expect(toInlineSvg('<svg><g/></svg>')).toBe('<svg><g/></svg>');
  });

  it('leaves engine output unchanged — it already starts at <svg', () => {
    expect(toInlineSvg(ENGINE_WELCOME_SVG)).toBe(ENGINE_WELCOME_SVG);
  });
});

describe('ensureStartDirective', () => {
  it('wraps bare source', () => {
    expect(ensureStartDirective('A -> B')).toBe('@startuml\nA -> B\n@enduml');
  });

  it('leaves an existing @startuml block unchanged', () => {
    expect(ensureStartDirective(GOOD_SOURCE)).toBe(GOOD_SOURCE);
  });

  it('leaves @startjson unchanged — wrapping it would break the diagram', () => {
    const json = '@startjson\n{"a":1}\n@endjson';
    expect(ensureStartDirective(json)).toBe(json);
  });

  it.each([
    '@startyaml',
    '@startgantt',
    '@startsalt',
    '@startwbs',
    '@startmindmap',
    '@startditaa',
  ])('recognizes %s as already-wrapped', (directive) => {
    const source = `${directive}\ncontent\n`;
    expect(ensureStartDirective(source)).toBe(source);
  });

  it('recognizes a directive that is not on the first line', () => {
    const source = "' a leading comment\n@startuml\nA -> B\n@enduml";
    expect(ensureStartDirective(source)).toBe(source);
  });

  it('recognizes an indented directive', () => {
    const source = '  @startuml\nA -> B\n  @enduml';
    expect(ensureStartDirective(source)).toBe(source);
  });

  it('is case-insensitive', () => {
    const source = '@StartUml\nA -> B\n@endUml';
    expect(ensureStartDirective(source)).toBe(source);
  });

  it('wraps source that merely mentions @startuml mid-line', () => {
    expect(ensureStartDirective('note: use @startuml')).toBe(
      '@startuml\nnote: use @startuml\n@enduml',
    );
  });
});

describe('isWelcomeSvg', () => {
  it('detects the placeholder the engine returns for bare source', () => {
    expect(isWelcomeSvg(ENGINE_WELCOME_SVG)).toBe(true);
  });

  it('does not fire on a real diagram', () => {
    expect(isWelcomeSvg(renderSync(GOOD_SOURCE))).toBe(false);
  });

  it('does not fire on the 0x0 SVG', () => {
    expect(isWelcomeSvg(ENGINE_EMPTY_SVG)).toBe(false);
  });
});

describe('isEmptySvg', () => {
  it('detects the 0x0 SVG the engine returns for a syntax error', () => {
    expect(isEmptySvg(ENGINE_EMPTY_SVG)).toBe(true);
  });

  it('does not fire on a real diagram', () => {
    expect(isEmptySvg(renderSync(GOOD_SOURCE))).toBe(false);
  });

  it('does not fire on the Welcome placeholder', () => {
    expect(isEmptySvg(ENGINE_WELCOME_SVG)).toBe(false);
  });

  it('matches the style form on its own', () => {
    expect(isEmptySvg('<svg style="width:0px;height:0px;"></svg>')).toBe(true);
  });

  it('matches a unitless zero width', () => {
    expect(isEmptySvg('<svg width="0" height="0"></svg>')).toBe(true);
  });
});

describe('errorPanelHtml', () => {
  it('escapes the message and the source', () => {
    const html = errorPanelHtml('bad <thing>', 'A -> "B" & C');
    expect(html).toContain('bad &lt;thing&gt;');
    expect(html).toContain('A -&gt; &quot;B&quot; &amp; C');
    expect(html).not.toContain('<thing>');
  });

  it('uses the default wrapper class and an -error modifier', () => {
    expect(errorPanelHtml('m', 's')).toContain(
      `class="${DEFAULT_WRAPPER_CLASS} ${DEFAULT_WRAPPER_CLASS}-error"`,
    );
  });

  it('honors a custom class', () => {
    expect(errorPanelHtml('m', 's', 'my-cls')).toContain(
      'class="my-cls my-cls-error"',
    );
  });
});

describe('defaults', () => {
  it('exposes the D7 fence language and aliases', () => {
    expect(DEFAULT_RENDER_LANGUAGE).toBe('plantuml');
    expect(DEFAULT_ALIASES).toEqual(['puml', 'uml']);
  });
});

describe('committed fixtures still match live engine output', () => {
  it('bare source still yields the Welcome placeholder', () => {
    expect(renderSync('A -> B')).toBe(ENGINE_WELCOME_SVG);
  });

  it('a syntax error in a wrapped block still yields the 0x0 SVG', () => {
    expect(renderSync('@startuml\nclazz Foo {\n@enduml')).toBe(ENGINE_EMPTY_SVG);
  });

  it('ensureStartDirective turns the Welcome case into a real diagram', () => {
    const svg = renderSync(ensureStartDirective('A -> B'));
    expect(isWelcomeSvg(svg)).toBe(false);
    expect(isEmptySvg(svg)).toBe(false);
  });
});
