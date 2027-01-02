/**
 * Tests for the pure helpers in shared.ts.
 *
 * ENGINE_* fixtures are verbatim @knowvah/plantuml-engine output, captured once and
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
import { renderSync } from '@knowvah/plantuml-engine';
import {
  DEFAULT_ALIASES,
  DEFAULT_RENDER_LANGUAGE,
  DEFAULT_WRAPPER_CLASS,
  ensureStartDirective,
  errorPanelHtml,
  escapeHtml,
  isBlankSvg,
  isEmptySvg,
  isErrorDiagramSvg,
  isWelcomeSvg,
  noDiagramText,
  plantUmlErrorText,
  parseFenceInfo,
  svgProblem,
  toInlineSvg,
} from './shared.js';

/** renderSync('@startuml\nclazz Foo {\n@enduml') — a syntax error inside a valid block. */
const ENGINE_EMPTY_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" version=\"1.1\" data-diagram-type=\"CLASS\" style=\"width:0px;height:0px;background:#FFFFFF;\" width=\"0px\" height=\"0px\" viewBox=\"0 0 0 0\" zoomAndPan=\"magnify\" preserveAspectRatio=\"none\" contentStyleType=\"text/css\"><?plantuml $version$?><defs></defs><g></g></svg>";

/** renderSync('@startuml\n@enduml') — a block with nothing in it. */
const ENGINE_WELCOME_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" version=\"1.1\" style=\"width:533px;height:227px;background:#FFFFFF;\" width=\"533px\" height=\"227px\" viewBox=\"0 0 533 227\" zoomAndPan=\"magnify\" preserveAspectRatio=\"none\" contentStyleType=\"text/css\"><?plantuml $version$?><defs/><g font-family=\"sans-serif\" lengthAdjust=\"spacing\"><text x=\"5\" y=\"14.333\" font-size=\"12\" font-weight=\"700\" fill=\"#000\" textLength=\"122.8\">Welcome to PlantUML!</text><text x=\"5\" y=\"26.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"38.333\" font-size=\"12\" fill=\"#000\" textLength=\"245.7\">You can start with a simple UML Diagram like:</text><text x=\"5\" y=\"50.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"62.333\" font-family=\"monospace\" font-size=\"12\" fill=\"#000\" textLength=\"92.6\">Bob->Alice: Hello</text><text x=\"5\" y=\"74.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"86.333\" font-size=\"12\" fill=\"#000\" textLength=\"13.3\">Or</text><text x=\"5\" y=\"98.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"110.333\" font-family=\"monospace\" font-size=\"12\" fill=\"#000\" textLength=\"77.5\">class Example</text><text x=\"5\" y=\"122.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"134.333\" font-size=\"12\" fill=\"#000\" textLength=\"301.9\">You will find more information about PlantUML syntax on</text><text x=\"310.2\" y=\"134.333\" font-size=\"12\" fill=\"#000\" text-decoration=\"underline\" textLength=\"107.4\">https://plantuml.com</text><text x=\"5\" y=\"146.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"158.333\" font-size=\"12\" fill=\"#000\" textLength=\"92.2\">(Details by typing</text><text x=\"100.5\" y=\"158.333\" font-family=\"monospace\" font-size=\"12\" fill=\"#000\" textLength=\"37.5\">license</text><text x=\"141.3\" y=\"158.333\" font-size=\"12\" fill=\"#000\" textLength=\"48.8\">keyword)</text><text x=\"5\" y=\"170.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"182.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"194.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"206.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"218.333\" font-size=\"12\" fill=\"#000\"> </text><image width=\"80\" height=\"71\" x=\"447.6\" y=\"150\" xlink:href=\"data:image/png;base64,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\"/></g></svg>";

/**
 * renderSync('@startuml\nclazz Foo {\n@enduml') — a syntax error inside a valid
 * block. The engine draws PlantUML's error diagram: the Welcome banner, then the
 * offending source and the parser's complaint. Note it contains the Welcome text
 * too, which is why isErrorDiagramSvg has to be tested before isWelcomeSvg.
 */
const ENGINE_ERROR_DIAGRAM_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" version=\"1.1\" style=\"width:533px;height:284px;background:#FFFFFF;\" width=\"533px\" height=\"284px\" viewBox=\"0 0 533 284\" zoomAndPan=\"magnify\" preserveAspectRatio=\"none\" contentStyleType=\"text/css\"><?plantuml $version$?><defs/><g font-family=\"sans-serif\" lengthAdjust=\"spacing\"><rect x=\"0\" y=\"0\" width=\"532.6\" height=\"178\" fill=\"#FFF\" stroke=\"#FFF\" stroke-width=\"1\"/><text x=\"5\" y=\"14.333\" font-size=\"12\" font-weight=\"700\" fill=\"#000\" textLength=\"122.8\">Welcome to PlantUML!</text><text x=\"5\" y=\"26.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"38.333\" font-size=\"12\" fill=\"#000\" textLength=\"245.7\">You can start with a simple UML Diagram like:</text><text x=\"5\" y=\"50.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"62.333\" font-family=\"monospace\" font-size=\"12\" fill=\"#000\" textLength=\"92.6\">Bob->Alice: Hello</text><text x=\"5\" y=\"74.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"86.333\" font-size=\"12\" fill=\"#000\" textLength=\"13.3\">Or</text><text x=\"5\" y=\"98.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"110.333\" font-family=\"monospace\" font-size=\"12\" fill=\"#000\" textLength=\"77.5\">class Example</text><text x=\"5\" y=\"122.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"134.333\" font-size=\"12\" fill=\"#000\" textLength=\"301.9\">You will find more information about PlantUML syntax on</text><text x=\"310.2\" y=\"134.333\" font-size=\"12\" fill=\"#000\" text-decoration=\"underline\" textLength=\"107.4\">https://plantuml.com</text><text x=\"5\" y=\"146.333\" font-size=\"12\" fill=\"#000\"> </text><text x=\"5\" y=\"158.333\" font-size=\"12\" fill=\"#000\" textLength=\"92.2\">(Details by typing</text><text x=\"100.5\" y=\"158.333\" font-family=\"monospace\" font-size=\"12\" fill=\"#000\" textLength=\"37.5\">license</text><text x=\"141.3\" y=\"158.333\" font-size=\"12\" fill=\"#000\" textLength=\"48.8\">keyword)</text><text x=\"5\" y=\"170.333\" font-size=\"12\" fill=\"#000\"> </text><image width=\"80\" height=\"71\" x=\"446.6\" y=\"6\" xlink:href=\"data:image/png;base64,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\"/><rect x=\"0\" y=\"178\" width=\"532.6\" height=\"105\" fill=\"#000\" stroke=\"#000\" stroke-width=\"1\"/><text x=\"5\" y=\"195\" font-size=\"12\" font-weight=\"700\" font-style=\"italic\" fill=\"#33FF02\" textLength=\"353.5\">plantuml-engine version 0.15.1 / unknown [Unknown compile time]</text><rect x=\"5\" y=\"203\" width=\"131.15\" height=\"19\" fill=\"#33FF02\" stroke=\"#33FF02\" stroke-width=\"1\"/><text x=\"6\" y=\"218\" font-size=\"14\" font-weight=\"700\" fill=\"#000\" textLength=\"129.15\">[From string (line 2) ]</text><text x=\"5\" y=\"236\" font-size=\"14\" font-weight=\"700\" fill=\"#33FF02\"> </text><text x=\"5\" y=\"250\" font-size=\"14\" font-weight=\"700\" fill=\"#33FF02\" textLength=\"64.05\">@startuml</text><text x=\"5\" y=\"264\" font-size=\"14\" font-weight=\"700\" fill=\"#33FF02\" text-decoration=\"wavy underline\" textLength=\"68.483\">clazz Foo {</text><text x=\"8.85\" y=\"278\" font-size=\"14\" font-weight=\"700\" fill=\"#F00\" textLength=\"310.8\">Syntax Error? (Assumed diagram type: sequence)</text></g></svg>";

/**
 * renderSync('A -> B') — no @start directive. Since engine 0.6.0 this is a bare
 * one-line image, with neither the Welcome banner nor the error-report marker.
 */
const ENGINE_NO_START_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" version=\"1.1\" style=\"width:349px;height:25px;background:#000000;\" width=\"349px\" height=\"25px\" viewBox=\"0 0 349 25\" zoomAndPan=\"magnify\" preserveAspectRatio=\"none\" contentStyleType=\"text/css\"><?plantuml $version$?><defs/><g font-family=\"sans-serif\" lengthAdjust=\"spacing\"><text x=\"5\" y=\"19\" fill=\"#33FF02\" font-size=\"14\" textLength=\"338.567\" font-weight=\"700\">No valid @start/@end found, please check the version</text></g></svg>";

/** renderSync('@startuml\nA -> B') — a block that is never closed. */
const ENGINE_UNCLOSED_SVG =
  "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" version=\"1.1\" style=\"width:187px;height:25px;background:#000000;\" width=\"187px\" height=\"25px\" viewBox=\"0 0 187 25\" zoomAndPan=\"magnify\" preserveAspectRatio=\"none\" contentStyleType=\"text/css\"><?plantuml $version$?><defs/><g font-family=\"sans-serif\" lengthAdjust=\"spacing\"><text x=\"5\" y=\"19\" fill=\"#33FF02\" font-size=\"14\" textLength=\"176.517\" font-weight=\"700\">@startuml without @enduml</text></g></svg>";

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
  it('detects the placeholder the engine returns for an empty block', () => {
    expect(isWelcomeSvg(ENGINE_WELCOME_SVG)).toBe(true);
  });

  it('does not fire on a real diagram', () => {
    expect(isWelcomeSvg(renderSync(GOOD_SOURCE))).toBe(false);
  });

  it('does not fire on the 0x0 SVG', () => {
    expect(isWelcomeSvg(ENGINE_EMPTY_SVG)).toBe(false);
  });
});

describe('noDiagramText', () => {
  it('reports the complaint for source with no @start directive', () => {
    expect(noDiagramText(ENGINE_NO_START_SVG)).toBe(
      'No valid @start/@end found, please check the version',
    );
  });

  it('names the directive left open', () => {
    expect(noDiagramText(ENGINE_UNCLOSED_SVG)).toBe('@startuml without @enduml');
  });

  it('does not fire on a diagram whose label quotes the complaint', () => {
    const svg = renderSync('@startuml\nA -> B : @startuml without @enduml\n@enduml');
    expect(svg).toContain('@startuml without @enduml');
    expect(noDiagramText(svg)).toBeUndefined();
  });

  it.each([
    ['a real diagram', renderSync(GOOD_SOURCE)],
    ['the Welcome placeholder', ENGINE_WELCOME_SVG],
    ['the error diagram', ENGINE_ERROR_DIAGRAM_SVG],
    ['the 0x0 SVG', ENGINE_EMPTY_SVG],
  ])('does not fire on %s', (_name, svg) => {
    expect(noDiagramText(svg)).toBeUndefined();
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
  it('an empty block still yields the Welcome placeholder', () => {
    expect(renderSync('@startuml\n@enduml')).toBe(ENGINE_WELCOME_SVG);
  });

  it('bare source still yields the no-valid-start image', () => {
    expect(renderSync('A -> B')).toBe(ENGINE_NO_START_SVG);
  });

  // Since engine 0.8.0 a theme adds lines to the block, so it no longer counts as empty.
  it.each(['dark', 'sketchy', 'monochrome'] as const)(
    'an empty block under the %s theme is reported, not shown as a blank image',
    (theme) => {
      const svg = renderSync('@startuml\n@enduml', { theme });
      expect(isWelcomeSvg(svg)).toBe(false);
      expect(isBlankSvg(svg)).toBe(true);
      expect(svgProblem(svg)).toBe('the diagram is empty.');
    },
  );

  it.each(['default', 'dark', 'sketchy', 'monochrome'] as const)(
    'a diagram under the %s theme is not reported',
    (theme) => {
      const svg = renderSync('@startuml\nrectangle " " as A\n@enduml', { theme });
      expect(isBlankSvg(svg)).toBe(false);
      expect(svgProblem(svg)).toBeUndefined();
    },
  );

  it('an unclosed block still yields the without-@end image', () => {
    expect(renderSync('@startuml\nA -> B')).toBe(ENGINE_UNCLOSED_SVG);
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

  it('ensureStartDirective turns bare source into a real diagram', () => {
    const svg = renderSync(ensureStartDirective('A -> B'));
    expect(noDiagramText(svg)).toBeUndefined();
    expect(isWelcomeSvg(svg)).toBe(false);
    expect(isEmptySvg(svg)).toBe(false);
  });
});
