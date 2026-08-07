/**
 * Docusaurus (MDX) support: a **remark plugin** that renders ` ```plantuml `
 * code blocks either at build time (default — a static `<div>` whose SVG is
 * injected via `dangerouslySetInnerHTML`, so it lands in the SSR'd HTML with no
 * client JS) or client-side (` ```plantuml client ` — a `<PlantUmlDiagram>`
 * React component). Non-PlantUML and `no-render` blocks are left alone.
 *
 * ```ts
 * // docusaurus.config.ts
 * import remarkPlantUml from '@knowvah/docusaurus-plugin-plantuml';
 * export default {
 *   presets: [['classic', {
 *     docs: { remarkPlugins: [[remarkPlantUml, { theme: 'dark' }]] },
 *   }]],
 * };
 * ```
 *
 * Docusaurus is the one host where rendering needs no workaround: a remark
 * transformer may be async, so `renderPlantUmlSvg` is awaited directly. There
 * is deliberately no preload/cache layer here — that exists only because
 * markdown-it's fence rule is synchronous, and this host has no markdown-it.
 */
import { visit } from 'unist-util-visit';
import {
  parseFenceInfo,
  renderPlantUmlSvg,
  resolveConfig,
  type ParsedFence,
  type PlantUmlOptions,
  type ResolvedConfig,
  type ThemeName,
} from '@knowvah/plantuml-core';
import type { Code, Root, RootContent } from 'mdast';

export type { PlantUmlOptions, ThemeName } from '@knowvah/plantuml-core';

// Minimal shapes of MDX JSX nodes (from mdast-util-mdx-jsx), typed locally to
// avoid a types-only dependency.
interface MdxJsxAttributeValueExpression {
  type: 'mdxJsxAttributeValueExpression';
  value: string;
  data: { estree: unknown };
}
interface MdxJsxAttribute {
  type: 'mdxJsxAttribute';
  name: string;
  value: string | null | MdxJsxAttributeValueExpression;
}
interface MdxJsxFlowElement {
  type: 'mdxJsxFlowElement';
  name: string;
  attributes: MdxJsxAttribute[];
  children: unknown[];
}

function attr(name: string, value: string | null): MdxJsxAttribute {
  return { type: 'mdxJsxAttribute', name, value };
}

/**
 * Wrap an estree expression in a Program — the shape MDX expects in
 * `mdxJsxAttributeValueExpression.data.estree`.
 */
function programEstree(expression: unknown): unknown {
  return {
    type: 'Program',
    sourceType: 'module',
    comments: [],
    body: [{ type: 'ExpressionStatement', expression }],
  };
}

/** A JSX expression attribute `name={<expr>}`. */
function exprAttr(name: string, source: string, expression: unknown): MdxJsxAttribute {
  return {
    type: 'mdxJsxAttribute',
    name,
    value: {
      type: 'mdxJsxAttributeValueExpression',
      value: source,
      data: { estree: programEstree(expression) },
    },
  };
}

/** `dangerouslySetInnerHTML={{ __html: "…" }}`. */
function innerHtmlAttr(html: string): MdxJsxAttribute {
  const property = {
    type: 'Property',
    method: false,
    shorthand: false,
    computed: false,
    kind: 'init',
    key: { type: 'Identifier', name: '__html' },
    value: { type: 'Literal', value: html },
  };
  return exprAttr('dangerouslySetInnerHTML', `{ __html: ${JSON.stringify(html)} }`, {
    type: 'ObjectExpression',
    properties: [property],
  });
}

/** A string-literal expression attribute `name={"…"}` — safe for any content. */
function stringExprAttr(name: string, value: string): MdxJsxAttribute {
  return exprAttr(name, JSON.stringify(value), { type: 'Literal', value });
}

function diagramElement(svg: string, cfg: ResolvedConfig): MdxJsxFlowElement {
  return {
    type: 'mdxJsxFlowElement',
    name: 'div',
    attributes: [attr('className', cfg.wrapperClass), innerHtmlAttr(svg)],
    children: [],
  };
}

function errorElement(message: string, cfg: ResolvedConfig): MdxJsxFlowElement {
  return {
    type: 'mdxJsxFlowElement',
    name: 'div',
    attributes: [attr('className', `${cfg.wrapperClass}-error`), attr('role', 'alert')],
    children: [{ type: 'text', value: `PlantUML error: ${message}` }],
  };
}

/** Client mode: a `<PlantUmlDiagram>` that renders in the browser. */
function clientElement(
  source: string,
  theme: ThemeName,
  cfg: ResolvedConfig,
): MdxJsxFlowElement {
  return {
    type: 'mdxJsxFlowElement',
    name: 'PlantUmlDiagram',
    attributes: [
      stringExprAttr('source', source),
      attr('theme', theme),
      attr('className', cfg.wrapperClass),
    ],
    children: [],
  };
}

/** One matched code node, with where it sits in its parent. */
interface Match {
  node: Code;
  parent: { children: RootContent[] };
  index: number;
}

/**
 * mdast splits a fence info-string into `lang` and `meta`; core's parser wants
 * it whole. Rejoining here keeps both call sites reading the same thing.
 */
function fenceInfoOf(node: Code): ParsedFence {
  // Built by concatenation rather than one template literal: a nested backtick
  // inside a `${…}` substitution breaks the complexity checker's tokenizer,
  // which then reads this and the next two functions as a single 35-line unit.
  const meta = node.meta ? ' ' + node.meta : '';
  return parseFenceInfo((node.lang ?? '') + meta);
}

/** True when this fence's language selects PlantUML rendering. */
function selectsPlantUml(lang: string, cfg: ResolvedConfig): boolean {
  return lang === cfg.renderLanguage || cfg.aliases.includes(lang);
}

/**
 * Render one block at build time.
 *
 * A fence holding several `@startuml` blocks becomes several elements (D8) —
 * `renderPlantUmlSvg` returns one SVG per block, and all of them are emitted.
 */
async function buildElements(
  source: string,
  theme: ThemeName,
  cfg: ResolvedConfig,
  options: PlantUmlOptions & { basePath?: string },
): Promise<MdxJsxFlowElement[]> {
  try {
    const svgs = await renderPlantUmlSvg(source, { ...options, theme });
    return svgs.map((svg: string) => diagramElement(svg, cfg));
  } catch (err: unknown) {
    if (cfg.onError === 'throw') throw err;
    return [errorElement(String((err as Error)?.message ?? err), cfg)];
  }
}

/** Build the replacement nodes for one matched code block. */
async function replacementsFor(
  match: Match,
  cfg: ResolvedConfig,
  options: PlantUmlOptions & { basePath?: string },
): Promise<MdxJsxFlowElement[]> {
  const info = fenceInfoOf(match.node);
  const theme = info.theme ?? cfg.theme;
  if ((info.mode ?? cfg.mode) === 'client') {
    return [clientElement(match.node.value, theme, cfg)];
  }
  return buildElements(match.node.value, theme, cfg, options);
}

/**
 * Remark plugin. Replaces PlantUML code blocks with build-time SVG (default) or
 * a `<PlantUmlDiagram>` client component; `no-render` and non-PlantUML blocks
 * are untouched.
 */
export function remarkPlantUml(
  options: PlantUmlOptions & { basePath?: string } = {},
) {
  const cfg = resolveConfig(options);

  return async (tree: Root): Promise<void> => {
    const matches: Match[] = [];
    // visit() is synchronous, so collect first and render after. Mutating the
    // tree mid-walk would also invalidate the indices this needs.
    visit(tree, 'code', (node: Code, index?: number, parent?: unknown) => {
      if (parent == null || index == null) return;
      const info = fenceInfoOf(node);
      if (!selectsPlantUml(info.lang, cfg) || info.noRender) return;
      matches.push({ node, parent: parent as { children: RootContent[] }, index });
    });

    const rendered = await Promise.all(
      matches.map((m) => replacementsFor(m, cfg, options)),
    );

    // Splice back to front: an earlier multi-block fence expanding to several
    // nodes would otherwise shift every later index.
    for (let i = matches.length - 1; i >= 0; i--) {
      const { parent, index } = matches[i];
      parent.children.splice(index, 1, ...(rendered[i] as unknown as RootContent[]));
    }
  };
}

export default remarkPlantUml;
