/**
 * `@knowvah/vitepress-plugin-plantuml`
 *
 * Render PlantUML fenced code blocks to inline SVG in VitePress **at build
 * time** — no client-side JavaScript, no flash of unrendered code.
 *
 * ```ts
 * // docs/.vitepress/config.ts
 * import { defineConfig } from 'vitepress';
 * import { withPlantUml } from '@knowvah/vitepress-plugin-plantuml';
 *
 * export default withPlantUml(defineConfig({ title: 'My Docs' }), {
 *   theme: 'dark',
 * });
 * ```
 *
 * Per-fence options use the **space-separated** form — ```` ```plantuml theme=dark ````
 * — never braces. VitePress reserves `{…}` in fence info for line highlighting
 * and strips it before any plugin sees the info-string.
 */
import type { MarkdownIt } from 'markdown-it';
import {
  installPlantUmlFence,
  preloadPlantUml,
  type PlantUmlMarkdownOptions,
} from './markdown-it.js';

export {
  clearPlantUmlCache,
  installPlantUmlFence,
  parseFenceInfo,
  plantumlMarkdown,
  preloadPlantUml,
} from './markdown-it.js';
export type {
  PlantUmlMarkdownOptions,
  PlantUmlOptions,
  RenderMode,
  ThemeName,
} from './markdown-it.js';

/**
 * Minimal structural views of VitePress's config and of a Vite plugin. This
 * package depends on neither package's types, so nothing here requires
 * VitePress to be installed.
 */
export interface VitePluginLike {
  name: string;
  enforce?: 'pre' | 'post';
  transform?(code: string, id: string): Promise<null> | null;
}
interface MarkdownConfigLike {
  config?: (md: unknown) => void;
  [key: string]: unknown;
}
interface ViteConfigLike {
  plugins?: unknown[];
  [key: string]: unknown;
}
interface UserConfigLike {
  markdown?: MarkdownConfigLike;
  vite?: ViteConfigLike;
  [key: string]: unknown;
}

/** Strip Vite's query suffix (`/docs/a.md?foo`) before testing the extension. */
function isMarkdownId(id: string): boolean {
  return id.split('?', 1)[0].endsWith('.md');
}

/**
 * A `markdown.config` fragment for VitePress:
 *
 * ```ts
 * export default defineConfig({ markdown: vitepressPlantUml({ theme: 'dark' }) });
 * ```
 *
 * This installs the synchronous fence rule only. Rendering a diagram is
 * asynchronous, so on its own this yields **client-mode** output. Pair it with
 * {@link plantumlPreloadPlugin} for build-time SVG, or use
 * {@link withPlantUml}, which wires both.
 */
export default function vitepressPlantUml(
  options: PlantUmlMarkdownOptions = {},
): { config(md: MarkdownIt): void } {
  return {
    config(md: MarkdownIt) {
      installPlantUmlFence(md, options);
    },
  };
}

/**
 * The async half: a Vite plugin that renders every fence into the shared cache
 * before VitePress's markdown transform reads it.
 *
 * `enforce: 'pre'` is load-bearing. VitePress's own markdown-to-Vue conversion
 * is itself a Vite plugin, and the cache has to be warm before it runs.
 *
 * `transform` returns `null`: it reads the source to warm the cache and changes
 * nothing.
 */
export function plantumlPreloadPlugin(
  getLibrary: () => MarkdownIt | undefined,
  options: PlantUmlMarkdownOptions = {},
): VitePluginLike {
  return {
    name: 'plantuml-preload',
    enforce: 'pre',
    async transform(code: string, id: string) {
      const md = getLibrary();
      if (md !== undefined && isMarkdownId(id)) {
        await preloadPlantUml(md, code, options);
      }
      return null;
    },
  };
}

/**
 * Wrap a VitePress config so PlantUML fences render to inline SVG at build
 * time. Preserves any existing `markdown.config` hook and any existing Vite
 * plugins, so it composes with other markdown plugins:
 * `withPlantUml(withMermaid(defineConfig({ … })))`.
 *
 * @param config  the VitePress `UserConfig` (typically `defineConfig({…})`)
 * @param options PlantUML rendering options
 * @returns the same config object, mutated in place
 */
export function withPlantUml<T extends UserConfigLike>(
  config: T,
  options: PlantUmlMarkdownOptions = {},
): T {
  let library: MarkdownIt | undefined;

  const markdown: MarkdownConfigLike = (config.markdown ??= {});
  const prev = markdown.config;
  markdown.config = (md: unknown) => {
    library = md as MarkdownIt;
    installPlantUmlFence(library, options);
    prev?.(md);
  };

  const vite: ViteConfigLike = (config.vite ??= {});
  (vite.plugins ??= []).push(plantumlPreloadPlugin(() => library, options));

  return config;
}
