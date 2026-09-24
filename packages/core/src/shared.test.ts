/**
 * Tests for the pure helpers in shared.ts.
 *
 * ENGINE_* fixtures are verbatim @knowvah/plantuml-ts output, captured once and
 * committed. They are not hand-written: an invented fixture would test the
 * regex against itself, and these shapes are the whole reason the detectors
 * exist. The final describe block re-derives them from the live engine, so a
 * silent change in engine output fails here rather than surfacing as a blank
 * diagram on someone's page — which is exactly what it caught: the engine now
 * draws PlantUML's error diagram where it used to return an invisible 0×0 SVG.
 *
 * ENGINE_EMPTY_SVG is kept as a detector fixture even though current engine
 * builds no longer emit it, because isEmptySvg remains the backstop for an
 * invisible diagram.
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
  isErrorDiagramSvg,
  isWelcomeSvg,
  plantUmlErrorText,
  parseFenceInfo,
  toInlineSvg,
} from './shared.js';

/** renderSync('@startuml\nclazz Foo {\n@enduml') — a syntax error inside a valid block. */
const ENGINE_EMPTY_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" version=\"1.1\" data-diagram-type=\"CLASS\" style=\"width:0px;height:0px;background:#FFFFFF;\" width=\"0px\" height=\"0px\" viewBox=\"0 0 0 0\" zoomAndPan=\"magnify\" preserveAspectRatio=\"none\" contentStyleType=\"text/css\"><?plantuml $version$?><defs></defs><g></g></svg>";

/** renderSync('A -> B') — bare source, no @start directive. */
const ENGINE_WELCOME_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"422.6\" height=\"207.859\" viewBox=\"0 0 422.6 207.859\"><defs><marker id=\"arrow-sync\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-sync-back\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto-start-reverse\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-async\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-reply\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-replyAsync\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-extension\" markerWidth=\"12\" markerHeight=\"10\" refX=\"11\" refY=\"5\" orient=\"auto\"><polygon points=\"0 0, 11 5, 0 10\" fill=\"#FFF\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-implementation\" markerWidth=\"12\" markerHeight=\"10\" refX=\"11\" refY=\"5\" orient=\"auto\"><polygon points=\"0 0, 11 5, 0 10\" fill=\"#FFF\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-composition\" markerWidth=\"12\" markerHeight=\"8\" refX=\"11\" refY=\"4\" orient=\"auto\"><polygon points=\"0 4, 5 0, 11 4, 5 8\" fill=\"#000000\"/></marker><marker id=\"arrow-aggregation\" markerWidth=\"12\" markerHeight=\"8\" refX=\"11\" refY=\"4\" orient=\"auto\"><polygon points=\"0 4, 5 0, 11 4, 5 8\" fill=\"#FFF\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-dependency\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-lost\" markerWidth=\"8\" markerHeight=\"8\" refX=\"4\" refY=\"4\" orient=\"auto\"><circle cx=\"4\" cy=\"4\" r=\"3\" fill=\"#000000\"/></marker><marker id=\"arrow-found\" markerWidth=\"8\" markerHeight=\"8\" refX=\"4\" refY=\"4\" orient=\"auto\"><circle cx=\"4\" cy=\"4\" r=\"3\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.5\"/></marker></defs><g font-family=\"sans-serif\" lengthAdjust=\"spacing\"><rect width=\"422.6\" height=\"207.859\" fill=\"#FFF\"/><rect x=\"0\" y=\"0\" width=\"422.6\" height=\"207.859\" fill=\"#FFF\" stroke=\"#FFF\"/><text x=\"5\" y=\"16.602\" font-size=\"12\" font-weight=\"bold\" font-style=\"normal\" fill=\"#000\">Welcome to PlantUML!</text><text x=\"5\" y=\"30.734\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"44.867\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">You can start with a simple UML Diagram like:</text><text x=\"5\" y=\"59\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"73.133\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">Bob->Alice: Hello</text><text x=\"5\" y=\"87.266\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"101.398\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">Or</text><text x=\"5\" y=\"115.531\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"129.664\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">class Example</text><text x=\"5\" y=\"143.797\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"157.93\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">You will find more information about PlantUML syntax on</text><text x=\"310.2\" y=\"157.93\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\" text-decoration=\"underline\">https://plantuml.com</text><text x=\"5\" y=\"172.062\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"186.195\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">(Details by typing</text><text x=\"100.5\" y=\"186.195\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">license</text><text x=\"138\" y=\"186.195\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">keyword)</text><text x=\"5\" y=\"200.328\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text></g></svg>";

/**
 * renderSync('@startuml\nclazz Foo {\n@enduml') — a syntax error inside a valid
 * block. The engine draws PlantUML's error diagram: the Welcome banner, then the
 * offending source and the parser's complaint. Note it contains the Welcome text
 * too, which is why isErrorDiagramSvg has to be tested before isWelcomeSvg.
 */
const ENGINE_ERROR_DIAGRAM_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"422.6\" height=\"314.433\" viewBox=\"0 0 422.6 314.433\"><defs><marker id=\"arrow-sync\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-sync-back\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto-start-reverse\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-async\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-reply\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polygon points=\"0 0, 10 3.5, 0 7\" fill=\"#000000\"/></marker><marker id=\"arrow-replyAsync\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-extension\" markerWidth=\"12\" markerHeight=\"10\" refX=\"11\" refY=\"5\" orient=\"auto\"><polygon points=\"0 0, 11 5, 0 10\" fill=\"#FFF\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-implementation\" markerWidth=\"12\" markerHeight=\"10\" refX=\"11\" refY=\"5\" orient=\"auto\"><polygon points=\"0 0, 11 5, 0 10\" fill=\"#FFF\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-composition\" markerWidth=\"12\" markerHeight=\"8\" refX=\"11\" refY=\"4\" orient=\"auto\"><polygon points=\"0 4, 5 0, 11 4, 5 8\" fill=\"#000000\"/></marker><marker id=\"arrow-aggregation\" markerWidth=\"12\" markerHeight=\"8\" refX=\"11\" refY=\"4\" orient=\"auto\"><polygon points=\"0 4, 5 0, 11 4, 5 8\" fill=\"#FFF\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-dependency\" markerWidth=\"10\" markerHeight=\"7\" refX=\"9\" refY=\"3.5\" orient=\"auto\"><polyline points=\"0 0, 9 3.5, 0 7\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.5\"/></marker><marker id=\"arrow-lost\" markerWidth=\"8\" markerHeight=\"8\" refX=\"4\" refY=\"4\" orient=\"auto\"><circle cx=\"4\" cy=\"4\" r=\"3\" fill=\"#000000\"/></marker><marker id=\"arrow-found\" markerWidth=\"8\" markerHeight=\"8\" refX=\"4\" refY=\"4\" orient=\"auto\"><circle cx=\"4\" cy=\"4\" r=\"3\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.5\"/></marker></defs><g font-family=\"sans-serif\" lengthAdjust=\"spacing\"><rect width=\"422.6\" height=\"314.433\" fill=\"#FFF\"/><rect x=\"0\" y=\"0\" width=\"422.6\" height=\"207.859\" fill=\"#FFF\" stroke=\"#FFF\"/><text x=\"5\" y=\"16.602\" font-size=\"12\" font-weight=\"bold\" font-style=\"normal\" fill=\"#000\">Welcome to PlantUML!</text><text x=\"5\" y=\"30.734\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"44.867\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">You can start with a simple UML Diagram like:</text><text x=\"5\" y=\"59\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"73.133\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">Bob->Alice: Hello</text><text x=\"5\" y=\"87.266\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"101.398\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">Or</text><text x=\"5\" y=\"115.531\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"129.664\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">class Example</text><text x=\"5\" y=\"143.797\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"157.93\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">You will find more information about PlantUML syntax on</text><text x=\"310.2\" y=\"157.93\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\" text-decoration=\"underline\">https://plantuml.com</text><text x=\"5\" y=\"172.062\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><text x=\"5\" y=\"186.195\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">(Details by typing</text><text x=\"100.5\" y=\"186.195\" font-family=\"monospace\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">license</text><text x=\"138\" y=\"186.195\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\">keyword)</text><text x=\"5\" y=\"200.328\" font-size=\"12\" font-weight=\"normal\" font-style=\"normal\" fill=\"#000\"> </text><rect x=\"0\" y=\"207.859\" width=\"422.6\" height=\"106.574\" fill=\"#000\" stroke=\"#000\"/><text x=\"5\" y=\"224.461\" font-size=\"12\" font-weight=\"bold\" font-style=\"italic\" fill=\"#33FF02\">plantuml-ts version 0.1.0 / unknown [Unknown compile time]</text><rect x=\"5\" y=\"225.992\" width=\"131.15\" height=\"21.488\" fill=\"#33FF02\" stroke=\"#33FF02\"/><text x=\"6\" y=\"240.527\" font-size=\"14\" font-weight=\"bold\" font-style=\"normal\" fill=\"#000\">[From string (line 2) ]</text><text x=\"5\" y=\"257.015\" font-size=\"14\" font-weight=\"bold\" font-style=\"normal\" fill=\"#33FF02\"> </text><text x=\"5\" y=\"273.504\" font-size=\"14\" font-weight=\"bold\" font-style=\"normal\" fill=\"#33FF02\">@startuml</text><text x=\"5\" y=\"289.992\" font-size=\"14\" font-weight=\"bold\" font-style=\"normal\" fill=\"#33FF02\" text-decoration=\"wavy underline\">clazz Foo {</text><text x=\"5\" y=\"306.48\" font-size=\"14\" font-weight=\"bold\" font-style=\"normal\" fill=\"#F00\">Syntax Error? (Assumed diagram type: class)</text></g></svg>";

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

describe('plantUmlErrorText', () => {
  it('extracts and decodes the complaint line', () => {
    const svg = '<text x="1">A &amp; error</text>';
    expect(plantUmlErrorText(svg)).toBe('A & error');
  });

  it('returns undefined when no line matches /error/i', () => {
    const svg = '<text x="1">all good</text>';
    expect(plantUmlErrorText(svg)).toBeUndefined();
  });

  it('returns undefined on the Welcome placeholder (no error line)', () => {
    expect(plantUmlErrorText(ENGINE_WELCOME_SVG)).toBeUndefined();
  });

  it('does not exhibit polynomial blowup on adversarial input', () => {
    const adversarial = '<text'.repeat(50_000);
    const start = performance.now();
    const result = plantUmlErrorText(adversarial);
    const elapsed = performance.now() - start;
    expect(result).toBeUndefined();
    expect(elapsed).toBeLessThan(100);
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

  it('a syntax error in a wrapped block still yields the error diagram', () => {
    expect(renderSync('@startuml\nclazz Foo {\n@enduml')).toBe(ENGINE_ERROR_DIAGRAM_SVG);
  });

  it('the error diagram reports the parser complaint, not just the banner', () => {
    const svg = renderSync('@startuml\nclazz Foo {\n@enduml');
    expect(isErrorDiagramSvg(svg)).toBe(true);
    expect(plantUmlErrorText(svg)).toMatch(/Syntax Error/i);
    // It carries the Welcome banner as well — hence the ordering requirement.
    expect(isWelcomeSvg(svg)).toBe(true);
  });

  it('ensureStartDirective turns the Welcome case into a real diagram', () => {
    const svg = renderSync(ensureStartDirective('A -> B'));
    expect(isWelcomeSvg(svg)).toBe(false);
    expect(isEmptySvg(svg)).toBe(false);
  });
});
