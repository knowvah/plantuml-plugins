/**
 * Client-side render: PlantUML source becomes SVG markup, synchronously, in the
 * browser. This is the `@knowvah/plantuml-core/browser` entry point, and it is
 * bundled straight into browsers and into JetBrains' JCEF panels — so it must
 * contain **no Node built-ins**.
 *
 * Sync covers every diagram type: all 14 diagram plugins implement `layoutSync`.
 * The one thing sync rendering cannot do is *fetch*, which is why `!include`
 * needs a pre-resolved store here. Without one this module refuses the render up
 * front and names the include.
 */
import { renderSync, renderXdotPagesSync, type ElkBackend } from '@knowvah/plantuml-engine';
import {
  DEFAULT_WRAPPER_CLASS,
  ensureStartDirective,
  errorPanelHtml,
  escapeHtml,
  svgProblem,
  toInlineSvg,
  type ThemeName,
} from './shared.js';

/** Loads the ELK layout engine, for {@link BrowserRenderOptions.elk}. */
export { loadElk, type ElkBackend } from '@knowvah/plantuml-engine';

/** Finds an included file when the diagram asks for it. Must answer at once. */
export interface IncludeLookup {
  /** The text at `path`, or `undefined` when there is none. */
  get(path: string): string | undefined;
  has(path: string): boolean;
  /** The text of a `<bundle/thing>` include, given without its brackets. */
  getPumlResource?(name: string): string | undefined;
}

export interface BrowserRenderOptions {
  theme?: ThemeName;
  wrapperClass?: string;
  /**
   * Pre-resolved includes: path → source. Enables `!include` in sync contexts.
   *
   * An include in the diagram itself is keyed exactly as written. A relative
   * include inside an included file is keyed from the diagram's folder:
   * `b.puml` named in `lib/a.puml` is `lib/b.puml`.
   *
   * Pass an {@link IncludeLookup} instead when the paths are not known up front.
   */
  includeStore?: Record<string, string> | IncludeLookup;
  /**
   * The result of `await loadElk()`. Diagrams with `!pragma layout elk` need it,
   * because rendering here cannot wait for it to load. Others ignore it.
   */
  elk?: ElkBackend;
}

/** Matches an include directive and captures its target, one per line. */
const INCLUDE_RE = /^[ \t]*!include(?:sub|url|_many)?[ \t]+(\S+)/gim;

/** An include that cannot be resolved, and its line, counted from 1. */
interface IncludeProblem {
  message: string;
  line: number;
}

/** Matches the opening directive of each diagram block. */
const START_RE = /^[ \t]*@start\w+/gim;

/**
 * Why this source's includes cannot be resolved from `store`, or `undefined`
 * when they can. Keys are the include target exactly as written in the
 * directive — brackets included, for the `<bundle/thing>` stdlib form.
 */
function includeProblem(
  source: string,
  store: Record<string, string> | IncludeLookup | undefined,
): IncludeProblem | undefined {
  // A lookup only learns what is needed during the render.
  if (isLookup(store)) return undefined;
  for (const { 1: target, index } of source.matchAll(INCLUDE_RE)) {
    if (store !== undefined && target in store) continue;
    const message =
      store === undefined
        ? `!include ${target} cannot be resolved: client-side rendering is synchronous and cannot fetch. Pass includeStore, or render this diagram at build time.`
        : `!include ${target} is not present in the supplied includeStore.`;
    return { message, line: source.slice(0, index).split('\n').length };
  }
  return undefined;
}

function isLookup(
  store: Record<string, string> | IncludeLookup | undefined,
): store is IncludeLookup {
  return typeof store?.get === 'function';
}

/** Adapt a plain record to the engine's synchronous include-store shape. */
function asIncludeStore(store: Record<string, string> | IncludeLookup): IncludeLookup {
  if (isLookup(store)) return store;
  return {
    get: (path: string): string | undefined => store[path],
    has: (path: string): boolean => path in store,
  };
}

/** The engine's option for a store, left out when there is none. */
function storeOption(
  store: BrowserRenderOptions['includeStore'],
): { includeStore?: IncludeLookup } {
  return store === undefined ? {} : { includeStore: asIncludeStore(store) };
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
  if (badInclude !== undefined) return errorPanelHtml(badInclude.message, source, cls);

  let svg: string;
  try {
    svg = renderSync(wrapped, {
      theme: opts.theme ?? 'default',
      elk: opts.elk,
      ...storeOption(opts.includeStore),
    });
  } catch (e: unknown) {
    return errorPanelHtml(String((e as Error)?.message ?? e), source, cls);
  }

  const bad = svgProblem(svg);
  if (bad !== undefined) return errorPanelHtml(bad, source, cls);

  const blocks = [...wrapped.matchAll(START_RE)].length;
  return toInlineSvg(svg) + skippedBlocksNote(blocks, cls);
}

/** One page of a diagram as xdot, or why there is none. */
export type DiagramXdot =
  | { kind: 'graph'; xdot: string; nodes: number; edges: number }
  /** A type that is not drawn as a graph. {@link renderDiagram} draws it. */
  | { kind: 'unsupported'; diagramType: string }
  /**
   * `line` counts from 1 in the source as the caller passed it. `internal` is a
   * fault of the engine, not of the diagram.
   */
  | {
      kind: 'error';
      reason: 'source' | 'include' | 'internal';
      message: string;
      line?: number;
    };

/**
 * The first diagram in `source` as xdot: DOT text with positions and drawing
 * steps. One result per page (`newpage`). Never throws.
 */
export function renderDiagramXdot(
  source: string,
  opts: Pick<BrowserRenderOptions, 'includeStore' | 'elk'> = {},
): DiagramXdot[] {
  const wrapped = ensureStartDirective(source);
  // Wrapping puts one line above the author's first.
  const added = wrapped === source ? 0 : 1;

  const badInclude = includeProblem(wrapped, opts.includeStore);
  if (badInclude !== undefined) {
    const { message, line } = badInclude;
    return [{ kind: 'error', reason: 'include', message, line: line - added }];
  }
  try {
    const pages = renderXdotPagesSync(wrapped, {
      elk: opts.elk,
      ...storeOption(opts.includeStore),
    });
    return pages.map((page) =>
      page.kind === 'error' && page.line !== undefined
        ? { ...page, line: Math.max(1, page.line - added) }
        : page,
    );
  } catch (e: unknown) {
    return [{ kind: 'error', reason: 'internal', message: String((e as Error)?.message ?? e) }];
  }
}
