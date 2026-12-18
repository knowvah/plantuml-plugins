/**
 * Client-side render: PlantUML source becomes SVG markup, synchronously, in the
 * browser. This is the `@knowvah/plantuml-core/browser` entry point, and it is
 * bundled straight into browsers and into JetBrains' JCEF panels — so it must
 * contain **no Node built-ins**.
 *
 * Sync covers every diagram type: all 14 diagram plugins implement `layoutSync`.
 * The one thing sync rendering cannot do is *fetch*, which is why `!include`
 * needs a pre-resolved store here. Without one the engine does not complain — it
 * quietly returns PlantUML's welcome placeholder — so this module refuses the
 * render up front and names the include instead.
 */
import { renderSync } from '@knowvah/plantuml-engine';
import {
  DEFAULT_WRAPPER_CLASS,
  ensureStartDirective,
  errorPanelHtml,
  escapeHtml,
  isEmptySvg,
  isErrorDiagramSvg,
  isWelcomeSvg,
  plantUmlErrorText,
  toInlineSvg,
  type ThemeName,
} from './shared.js';

export interface BrowserRenderOptions {
  theme?: ThemeName;
  wrapperClass?: string;
  /** Pre-resolved includes: path → source. Enables `!include` in sync contexts. */
  includeStore?: Record<string, string>;
}

/** Matches an include directive and captures its target, one per line. */
const INCLUDE_RE = /^[ \t]*!include(?:sub|url|_many)?[ \t]+(\S+)/gim;

/** Matches the opening directive of each diagram block. */
const START_RE = /^[ \t]*@start\w+/gim;

/**
 * Why this source's includes cannot be resolved from `store`, or `undefined`
 * when they can. Keys are the include target exactly as written in the
 * directive — brackets included, for the `<bundle/thing>` stdlib form.
 */
function includeProblem(
  source: string,
  store: Record<string, string> | undefined,
): string | undefined {
  for (const [, target] of source.matchAll(INCLUDE_RE)) {
    if (store === undefined) {
      return `!include ${target} cannot be resolved: client-side rendering is synchronous and cannot fetch. Pass includeStore, or render this diagram at build time.`;
    }
    if (!(target in store)) {
      return `!include ${target} is not present in the supplied includeStore.`;
    }
  }
  return undefined;
}

/** Adapt a plain record to the engine's synchronous include-store shape. */
function asIncludeStore(store: Record<string, string>) {
  return {
    get: (path: string): string | undefined => store[path],
    has: (path: string): boolean => path in store,
  };
}

/** Why this SVG is not a usable diagram, or `undefined` when it is. */
function svgProblem(svg: string): string | undefined {
  // Same ordering as render.ts, and for the same reason: PlantUML's error
  // report sits below its Welcome banner, so the specific check must come
  // first or the vague one swallows it.
  if (isErrorDiagramSvg(svg)) {
    const reported = plantUmlErrorText(svg);
    return reported
      ? `PlantUML reported a syntax error: ${reported}`
      : 'PlantUML reported an error while parsing the diagram.';
  }
  if (isEmptySvg(svg)) return 'no output — likely a syntax error in the diagram.';
  if (isWelcomeSvg(svg)) {
    return 'the engine returned the PlantUML welcome placeholder instead of a diagram.';
  }
  return undefined;
}

/**
 * A note appended when the source holds more than one diagram block. There is
 * no synchronous `renderAll`, so client-side rendering shows the first block
 * only — silently dropping the rest would look like a rendering bug (D8).
 */
function skippedBlocksNote(count: number, cls: string): string {
  if (count <= 1) return '';
  const rest = count - 1;
  return (
    `<p class="${escapeHtml(cls)}-note">` +
    `Showing the first of ${count} diagrams; ${rest} more ` +
    `${rest === 1 ? 'was' : 'were'} skipped. Render at build time to see all of them.` +
    `</p>`
  );
}

/**
 * Render PlantUML source to SVG markup, or to error-panel HTML on failure.
 * Never throws — a component calling this has nowhere useful to put an
 * exception.
 */
export function renderDiagram(
  source: string,
  opts: BrowserRenderOptions = {},
): string {
  const cls = opts.wrapperClass ?? DEFAULT_WRAPPER_CLASS;
  // Order matters (D2): wrapping must happen before the engine sees the source.
  const wrapped = ensureStartDirective(source);

  const badInclude = includeProblem(wrapped, opts.includeStore);
  if (badInclude !== undefined) return errorPanelHtml(badInclude, source, cls);

  let svg: string;
  try {
    svg = renderSync(wrapped, {
      theme: opts.theme ?? 'default',
      ...(opts.includeStore === undefined
        ? {}
        : { includeStore: asIncludeStore(opts.includeStore) }),
    });
  } catch (e: unknown) {
    return errorPanelHtml(String((e as Error)?.message ?? e), source, cls);
  }

  const bad = svgProblem(svg);
  if (bad !== undefined) return errorPanelHtml(bad, source, cls);

  const blocks = [...wrapped.matchAll(START_RE)].length;
  return toInlineSvg(svg) + skippedBlocksNote(blocks, cls);
}
