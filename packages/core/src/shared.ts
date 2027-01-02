/**
 * Browser-safe pure helpers and option types shared by the build-time render
 * path, the client-side browser path, and the `<plantuml-diagram>` custom
 * element. No Node built-ins, and no type imports from `@knowvah/plantuml-engine` —
 * core defines its own option surface so an engine API change lands in one file
 * rather than eight packages.
 *
 * The detection helpers here are not defensive padding. `@knowvah/plantuml-engine`
 * never throws: every failure comes back as an SVG that looks like a successful
 * render. Telling those apart from a diagram is this module's job.
 */

/** How a diagram is rendered: at build time (inline static SVG) or client-side. */
export type RenderMode = 'build' | 'client';

/** Built-in PlantUML themes selectable per fence via `theme=`. */
export type ThemeName = 'default' | 'dark' | 'sketchy' | 'monochrome';

/** The default fence language, used when `renderLanguage` is unset. */
export const DEFAULT_RENDER_LANGUAGE = 'plantuml';

/** The default fence aliases, used when `aliases` is unset. */
export const DEFAULT_ALIASES: readonly string[] = ['puml', 'uml'];

/** The default CSS class on the wrapper `<div>` around each diagram. */
export const DEFAULT_WRAPPER_CLASS = 'plantuml-diagram';

/** The literal text PlantUML's placeholder diagram renders. */
const WELCOME_TEXT = 'Welcome to PlantUML!';

const THEME_NAMES: readonly ThemeName[] = [
  'default',
  'dark',
  'sketchy',
  'monochrome',
];

/** Options for the PlantUML-rendering plugins. */
export interface PlantUmlOptions {
  /**
   * The fenced-code info-string that triggers rendering. Default
   * `"plantuml"`.
   */
  renderLanguage?: string;
  /**
   * Additional info-strings treated as the render language. Default
   * `["puml", "uml"]`. Set to `[]` to render only `renderLanguage`.
   */
  aliases?: string[];
  /**
   * Default render mode. `"build"` (default) renders to inline SVG during the
   * site build; `"client"` renders in the browser on mount. Per-fence
   * override, space-separated in the info-string: ```` ```plantuml client ````
   * or ```` ```plantuml build ````.
   */
  mode?: RenderMode;
  /**
   * Theme applied to fences that do not specify one. Default `"default"`.
   * A diagram's own `!theme`, `skinparam` and `<style>` lines win over it.
   * Per-fence override: ```` ```plantuml theme=dark ````.
   */
  theme?: ThemeName;
  /** CSS class on the wrapper `<div>`. Default `"plantuml-diagram"`. */
  wrapperClass?: string;
  /**
   * `"panel"` (default) renders a readable error box in place of the diagram;
   * `"throw"` fails the build on the first bad diagram.
   */
  onError?: 'panel' | 'throw';
  /**
   * Build mode only: render with this millisecond timeout, so a
   * non-terminating diagram fails to an error panel instead of hanging the
   * build. Omit for fast in-process rendering (trusted author content).
   */
  timeout?: number;
}

/** A parsed fence info-string. */
export interface ParsedFence {
  lang: string;
  noRender: boolean;
  theme?: ThemeName;
  mode?: RenderMode;
}

const ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPE_MAP[c]);
}

function parseTheme(rest: string): ThemeName | undefined {
  const raw = rest.match(/\btheme\s*=\s*["']?([A-Za-z][\w-]*)["']?/)?.[1];
  if (raw === undefined) return undefined;
  const lower = raw.trim().toLowerCase();
  return THEME_NAMES.find((t) => t === lower);
}

/**
 * Parse a fence info-string: language + `no-render`/`client`/`build` flags +
 * `theme=`. There is deliberately no `engine=` — PlantUML has no analogue to
 * Graphviz's layout engines.
 *
 * @remarks Use the space-separated form, not `{…}` — VitePress reserves curly
 * braces in fence info for line highlighting and strips them before a plugin
 * sees the info-string.
 */
export function parseFenceInfo(info: string): ParsedFence {
  const trimmed = info.trim();
  const sp = trimmed.search(/\s/);
  const lang = sp === -1 ? trimmed : trimmed.slice(0, sp);
  const rest = sp === -1 ? '' : trimmed.slice(sp + 1);
  let mode: RenderMode | undefined;
  if (/\bclient\b/.test(rest)) mode = 'client';
  else if (/\bbuild\b/.test(rest)) mode = 'build';
  return {
    lang,
    noRender: /\bno-render\b/.test(rest),
    theme: parseTheme(rest),
    mode,
  };
}

/**
 * Strip anything before the root `<svg` so the fragment is valid to embed
 * inline inside HTML.
 */
export function toInlineSvg(svg: string): string {
  const i = svg.indexOf('<svg');
  return i > 0 ? svg.slice(i) : svg;
}

/**
 * Wrap bare source in `@startuml`/`@enduml`.
 *
 * Source with no `@start…` directive does not render as a diagram — the engine
 * returns an image of a complaint instead ({@link noDiagramText}). Wrapping is
 * therefore a requirement of the render path, not a convenience, and it must
 * run *before* the engine sees the source.
 *
 * Any member of the `@start…` family counts as already-wrapped (`@startuml`,
 * `@startjson`, `@startyaml`, `@startgantt`, `@startsalt`, `@startwbs`,
 * `@startmindmap`, …). Matching only `@startuml` would wrap a JSON or Gantt
 * diagram inside a UML block and break it.
 */
export function ensureStartDirective(source: string): string {
  if (/^[ \t]*@start\w+/im.test(source)) return source;
  return `@startuml\n${source}\n@enduml`;
}

/**
 * True when the engine returned PlantUML's "Welcome" placeholder instead of the
 * requested diagram, as it does for a block with nothing in it.
 */
export function isWelcomeSvg(svg: string): boolean {
  return svg.includes(WELCOME_TEXT);
}

/**
 * Present in PlantUML's own error diagram, which carries the engine version
 * alongside the offending source and the parser's complaint.
 */
export const ERROR_DIAGRAM_MARKER = 'plantuml-engine version';

/**
 * True when the engine rendered PlantUML's error diagram — the source echoed
 * back with the parser's complaint drawn beneath it.
 *
 * Must be tested *before* {@link isWelcomeSvg}: PlantUML draws the error report
 * below its Welcome banner, so the welcome text is present here too and would
 * otherwise claim the diagnosis and discard the specific one.
 */
export function isErrorDiagramSvg(svg: string): boolean {
  return svg.includes(ERROR_DIAGRAM_MARKER);
}

/**
 * PlantUML's own complaint, lifted out of its error diagram — e.g.
 * `Syntax Error? (Assumed diagram type: class)`. Returns `undefined` when the
 * SVG carries no such line, so callers can fall back to a generic message.
 *
 * The engine draws each line of the report as its own `<text>` element, so the
 * complaint is matched among them rather than parsed positionally.
 */
export function plantUmlErrorText(svg: string): string | undefined {
  for (const text of svgTexts(svg)) {
    if (/error/i.test(text)) return text;
  }
  return undefined;
}

const ELK_PRAGMA = '!pragma layout elk';
const ELK_HELP_URL =
  'https://github.com/knowvah/plantuml-plugins/tree/main/packages/core#elk-layout';

/**
 * True when the diagram is fine but uses the ELK layout, which the engine's
 * sync renderer does not have. The engine says so below its echo of the source,
 * in words meant for its caller.
 */
function needsElk(svg: string): boolean {
  for (const text of svgTexts(svg)) {
    if (text.startsWith(`${ELK_PRAGMA} is not supported`)) return true;
  }
  return false;
}

/** What the engine draws when no `@start…`/`@end…` block could be read. */
const NO_DIAGRAM_RE = /^(?:No valid @start\/@end found\b.*|@start\w+ without @end\w+)$/i;

/**
 * The engine's complaint when the source holds no complete block — e.g.
 * `@startuml without @enduml` — or `undefined` when the SVG is anything else.
 *
 * Since engine 0.6.0 this image carries neither the Welcome banner nor
 * {@link ERROR_DIAGRAM_MARKER}. The complaint is its only text, which is what
 * tells it apart from a diagram whose label quotes the same words.
 */
export function noDiagramText(svg: string): string | undefined {
  const texts = svgTexts(svg);
  const first = texts.next();
  if (first.done || !texts.next().done) return undefined;
  return NO_DIAGRAM_RE.test(first.value) ? first.value : undefined;
}

/**
 * The decoded content of each `<text>` element, in document order.
 *
 * A forward `indexOf` scan rather than a regex: `/<text[^>]*>([^<]*)<\/text>/g`
 * is polynomial on input with many `<text` starts and no closing `>` (each
 * start position re-scans to end of string). Every index below only moves
 * forward, so the whole scan is O(n).
 */
function* svgTexts(svg: string): Generator<string, void> {
  const TAG_OPEN = '<text';
  const TAG_CLOSE = '>';
  const ELEMENT_CLOSE = '</text>';

  let pos = 0;
  for (;;) {
    const tagStart = svg.indexOf(TAG_OPEN, pos);
    if (tagStart === -1) return;

    const tagEnd = svg.indexOf(TAG_CLOSE, tagStart);
    if (tagEnd === -1) return;

    const elementEnd = svg.indexOf(ELEMENT_CLOSE, tagEnd);
    if (elementEnd === -1) return;

    yield decodeXmlEntities(svg.slice(tagEnd + 1, elementEnd)).trim();
    pos = elementEnd + ELEMENT_CLOSE.length;
  }
}

/** The five entities the engine escapes when drawing text into an SVG. */
function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * True when the engine returned an invisible 0×0 SVG. Older engine builds
 * produced this for a syntax error inside a well-formed `@startuml` block: the
 * document was structurally valid, so it embedded without complaint and
 * rendered as nothing at all. Current builds draw the error diagram instead —
 * see {@link isErrorDiagramSvg} — but this stays as the backstop, because an
 * invisible diagram is the one failure a reader cannot even see.
 */
export function isEmptySvg(svg: string): boolean {
  return (
    /\bwidth\s*=\s*"0(?:px)?"/.test(svg) ||
    /width\s*:\s*0px\s*;\s*height\s*:\s*0px/.test(svg)
  );
}

/** All that can follow the root group's start tag when nothing but the page background is drawn. */
const BLANK_BODY_RE = /^(?:<rect x="0" y="0"[^>]*\/>)?<\/g><\/svg>\s*$/;

/**
 * True when nothing is drawn, except perhaps the page background.
 *
 * Since engine 0.8.0 a theme adds lines to the block, so an empty block under a
 * theme is an empty diagram and not the {@link isWelcomeSvg} placeholder.
 */
export function isBlankSvg(svg: string): boolean {
  const group = svg.indexOf('<g');
  const bodyStart = group === -1 ? -1 : svg.indexOf('>', group);
  return bodyStart !== -1 && BLANK_BODY_RE.test(svg.slice(bodyStart + 1));
}

/** Why this SVG is not a usable diagram, or `undefined` when it is. */
export function svgProblem(svg: string): string | undefined {
  // Order matters. PlantUML draws its error report beneath the Welcome banner,
  // so an error diagram also satisfies isWelcomeSvg — checking welcome first
  // would report "welcome placeholder" for a plain syntax error and throw away
  // the parser's actual complaint.
  if (isErrorDiagramSvg(svg)) {
    // First, because plantUmlErrorText can pick a line of the echoed source.
    if (needsElk(svg)) {
      return (
        'the diagram uses the ELK layout, which is not loaded. ' +
        `Remove "${ELK_PRAGMA}", or load ELK: ${ELK_HELP_URL}`
      );
    }
    const reported = plantUmlErrorText(svg);
    return reported
      ? `PlantUML reported a syntax error: ${reported}`
      : 'PlantUML reported an error while parsing the diagram.';
  }
  const noDiagram = noDiagramText(svg);
  if (noDiagram !== undefined) return `PlantUML found no diagram: ${noDiagram}`;
  if (isEmptySvg(svg)) return 'no output — likely a syntax error in the diagram.';
  if (isBlankSvg(svg)) return 'the diagram is empty.';
  if (isWelcomeSvg(svg)) {
    return 'the engine returned the PlantUML welcome placeholder instead of a diagram.';
  }
  return undefined;
}

/**
 * A readable error box rendered in place of a diagram when `onError` is
 * `"panel"`. Shows what went wrong and the source that caused it.
 */
export function errorPanelHtml(
  message: string,
  source: string,
  cls: string = DEFAULT_WRAPPER_CLASS,
): string {
  return (
    `<div class="${escapeHtml(cls)} ${escapeHtml(cls)}-error">` +
    `<strong>PlantUML error:</strong> ${escapeHtml(message)}` +
    `<pre><code>${escapeHtml(source)}</code></pre>` +
    `</div>`
  );
}
