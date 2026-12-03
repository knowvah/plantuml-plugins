/**
 * Build-time render: PlantUML source becomes HTML — one inline `<svg>` per
 * `@startuml` block on success, or a readable error panel on failure. Runs in
 * Node.
 *
 * This is the only path that can resolve `!include`, because it can await;
 * `renderSync` cannot fetch, by design. It is also where `onError` becomes
 * meaningful: the engine never throws, so "did this fail?" is a question core
 * answers itself, using the detectors in `shared.ts` plus the build-only
 * backstop below.
 *
 * The optional `timeout` renders in a child process so a non-terminating
 * diagram aborts to an error panel instead of hanging the site build.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve as resolvePath } from 'node:path';
import { renderAll, stdlibRegistry } from '@knowvah/plantuml-engine';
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
  toInlineSvg,
  type PlantUmlOptions,
  type RenderMode,
  type ThemeName,
} from './shared.js';

/** Bundle name → the stdlib subpath whose module exports it. */
const EAGER_BUNDLES: Readonly<Record<string, () => Promise<unknown>>> = {
  c4: () => import('@knowvah/plantuml-stdlib/c4'),
  archimate: () => import('@knowvah/plantuml-stdlib/archimate'),
  cloudinsight: () => import('@knowvah/plantuml-stdlib/cloudinsight'),
  cloudogu: () => import('@knowvah/plantuml-stdlib/cloudogu'),
  bootstrap: () => import('@knowvah/plantuml-stdlib/bootstrap'),
  // The ./bootstrap module exports both bootstrap and bootstrap1.13.1, so five
  // lazy chunks cover all six eager bundles.
  'bootstrap1.13.1': () => import('@knowvah/plantuml-stdlib/bootstrap'),
};

/** The bundle names `!include <name/…>` resolves without a network round-trip. */
export const EAGER_BUNDLE_NAMES: readonly string[] = Object.keys(EAGER_BUNDLES);

/**
 * PlantUML's error diagram carries this banner. `render()` produces one — a
 * very wide, readable, but entirely un-styleable diagram — when an `!include`
 * names a bundle no registry can serve. The pre-flight below should make it
 * unreachable; this is the backstop for when it is not.
 */
/** Matches an include directive and captures its target, one per line. */
const INCLUDE_RE = /^[ \t]*!include(?:sub|url|_many)?[ \t]+(\S+)/gim;

/** Thrown when a render produced no usable diagram. Carries the source. */
export class PlantUmlRenderError extends Error {
  readonly source: string;

  constructor(message: string, source: string) {
    super(message);
    this.name = 'PlantUmlRenderError';
    this.source = source;
  }
}

// --- config -----------------------------------------------------------------

export interface ResolvedConfig {
  renderLanguage: string;
  aliases: string[];
  mode: RenderMode;
  theme: ThemeName;
  wrapperClass: string;
  onError: 'panel' | 'throw';
  timeout?: number;
}

const CONFIG_DEFAULTS = {
  renderLanguage: DEFAULT_RENDER_LANGUAGE,
  aliases: [...DEFAULT_ALIASES],
  mode: 'build',
  theme: 'default',
  wrapperClass: DEFAULT_WRAPPER_CLASS,
  onError: 'panel',
} satisfies Partial<ResolvedConfig>;

/** Merge caller options over the defaults, ignoring `undefined` values. */
export function resolveConfig(opts: PlantUmlOptions = {}): ResolvedConfig {
  const provided = Object.fromEntries(
    Object.entries(opts).filter((entry) => entry[1] !== undefined),
  );
  return { ...CONFIG_DEFAULTS, aliases: [...DEFAULT_ALIASES], ...provided };
}

// --- include pre-flight (D2) ------------------------------------------------

/** The include targets a source asks for, in source order. */
function includeTargets(source: string): string[] {
  return [...source.matchAll(INCLUDE_RE)].map((m) => m[1]);
}

/**
 * Why this source's includes cannot be resolved, or `undefined` when they can.
 *
 * Checked *before* rendering because the engine's failure here is not an error:
 * an unknown bundle comes back as PlantUML's "Welcome" placeholder, and a
 * relative include with no fetcher does the same. Both would embed happily into
 * a page as the wrong diagram.
 */
function includeProblem(source: string, basePath?: string): string | undefined {
  for (const target of includeTargets(source)) {
    if (target.startsWith('<')) {
      const bundle = target.slice(1).split('/')[0].toLowerCase();
      if (!(bundle in EAGER_BUNDLES)) {
        return `!include ${target} names stdlib bundle '${bundle}', which is not bundled. Available: ${EAGER_BUNDLE_NAMES.join(', ')}.`;
      }
    } else if (basePath === undefined) {
      return `!include ${target} is a relative include, but no basePath was supplied to resolve it against.`;
    }
  }
  return undefined;
}

// --- engine invocation ------------------------------------------------------

function eagerRegistry(): ReturnType<typeof stdlibRegistry> {
  return stdlibRegistry(EAGER_BUNDLES);
}

function fsFetcher(basePath: string): (url: string) => Promise<string> {
  return (url: string) => readFile(resolvePath(basePath, url), 'utf8');
}

async function renderInProcess(
  source: string,
  theme: ThemeName,
  basePath?: string,
): Promise<string[]> {
  return renderAll(source, {
    theme,
    stdlibRegistry: eagerRegistry(),
    ...(basePath === undefined ? {} : { fetcher: fsFetcher(basePath) }),
  });
}

// --- child-process worker (the `timeout` safe-mode, D9) ---------------------

// Inline ESM worker: read source from stdin, render, write JSON to stdout.
// Module URLs and options arrive by env so nothing depends on the on-disk
// layout — bundlers relocate and split files freely.
const CHILD_SCRIPT = [
  "const { renderAll, stdlibRegistry } = await import(process.env.PU_ENGINE);",
  "const stdlib = process.env.PU_STDLIB;",
  "const reg = stdlibRegistry(Object.fromEntries(",
  "  JSON.parse(process.env.PU_BUNDLES).map((b) => [b, () => import(stdlib)])));",
  "const opts = { theme: process.env.PU_THEME, stdlibRegistry: reg };",
  "if (process.env.PU_BASE) {",
  "  const { readFile } = await import('node:fs/promises');",
  "  const { resolve } = await import('node:path');",
  "  opts.fetcher = (u) => readFile(resolve(process.env.PU_BASE, u), 'utf8');",
  "}",
  "let input = ''; process.stdin.setEncoding('utf8');",
  "process.stdin.on('data', (c) => { input += c; });",
  "process.stdin.on('end', async () => {",
  "  try { process.stdout.write(JSON.stringify({ svgs: await renderAll(input, opts) })); }",
  "  catch (e) { process.stdout.write(JSON.stringify({ error: String(e?.message ?? e) })); }",
  "});",
].join('\n');

function childEnv(theme: ThemeName, basePath?: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PU_ENGINE: import.meta.resolve('@knowvah/plantuml-engine'),
    PU_STDLIB: import.meta.resolve('@knowvah/plantuml-stdlib'),
    PU_BUNDLES: JSON.stringify(EAGER_BUNDLE_NAMES),
    PU_THEME: theme,
    ...(basePath === undefined ? {} : { PU_BASE: basePath }),
  };
}

function renderInChild(
  source: string,
  theme: ThemeName,
  timeout: number,
  basePath?: string,
): string[] {
  let out: string;
  try {
    out = execFileSync(process.execPath, ['--input-type=module', '-e', CHILD_SCRIPT], {
      input: source,
      timeout,
      maxBuffer: 64 * 1024 * 1024,
      encoding: 'utf8',
      env: childEnv(theme, basePath),
    });
  } catch (err: unknown) {
    throw new PlantUmlRenderError(childErrorMessage(err, timeout), source);
  }
  const parsed = JSON.parse(out) as { svgs?: string[]; error?: string };
  if (parsed.svgs === undefined) {
    throw new PlantUmlRenderError(parsed.error ?? 'render failed', source);
  }
  return parsed.svgs;
}

function childErrorMessage(err: unknown, timeout: number): string {
  const e = err as { killed?: boolean; code?: string; signal?: string | null };
  if (e.killed === true || e.code === 'ETIMEDOUT' || e.signal != null) {
    return `Rendering exceeded the ${timeout}ms timeout and was aborted.`;
  }
  return `The diagram could not be rendered in the worker process: ${String(
    (err as Error)?.message ?? err,
  )}`;
}

// --- post-render sniffing (D2) ----------------------------------------------

/** Why this SVG is not a usable diagram, or `undefined` when it is. */
function svgProblem(svg: string): string | undefined {
  // Order matters. PlantUML draws its error report beneath the Welcome banner,
  // so an error diagram also satisfies isWelcomeSvg — checking welcome first
  // would report "welcome placeholder" for a plain syntax error and throw away
  // the parser's actual complaint.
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

// --- public surface ---------------------------------------------------------

/** Options accepted by both public render functions. */
export type BuildRenderOptions = PlantUmlOptions & { basePath?: string };

/**
 * Render every `@startuml` block to an inline-ready SVG string.
 *
 * Rejects with a {@link PlantUmlRenderError} when a block produced no usable
 * diagram — including the three cases the engine reports as success.
 */
export async function renderPlantUmlSvg(
  source: string,
  opts: BuildRenderOptions = {},
): Promise<string[]> {
  const cfg = resolveConfig(opts);
  // Order matters (D2): wrapping must happen before the engine sees the source,
  // or bare source silently renders the welcome placeholder instead.
  const wrapped = ensureStartDirective(source);

  const problem = includeProblem(wrapped, opts.basePath);
  if (problem !== undefined) throw new PlantUmlRenderError(problem, source);

  const svgs =
    cfg.timeout === undefined
      ? await renderInProcess(wrapped, cfg.theme, opts.basePath)
      : renderInChild(wrapped, cfg.theme, cfg.timeout, opts.basePath);

  if (svgs.length === 0) {
    throw new PlantUmlRenderError('the source contained no diagram.', source);
  }
  for (const svg of svgs) {
    const bad = svgProblem(svg);
    if (bad !== undefined) throw new PlantUmlRenderError(bad, source);
  }
  return svgs.map(toInlineSvg);
}

/**
 * Render one fence to HTML: an inline-SVG wrapper `<div>` per `@startuml`
 * block, or — on failure — an error panel (default) or a thrown build error.
 */
export async function renderPlantUmlHtml(
  source: string,
  opts: BuildRenderOptions = {},
): Promise<string> {
  const cfg = resolveConfig(opts);
  try {
    const svgs = await renderPlantUmlSvg(source, opts);
    const cls = escapeHtml(cfg.wrapperClass);
    return svgs.map((svg) => `<div class="${cls}">${svg}</div>\n`).join('');
  } catch (err: unknown) {
    const message = String((err as Error)?.message ?? err);
    if (cfg.onError === 'throw') {
      throw err instanceof PlantUmlRenderError
        ? err
        : new PlantUmlRenderError(message, source);
    }
    return errorPanelHtml(message, source, cfg.wrapperClass);
  }
}
