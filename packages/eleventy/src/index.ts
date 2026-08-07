/**
 * Eleventy (11ty) plugin: render PlantUML fenced code blocks — to inline SVG at
 * build time (default), or with `client` to a `<plantuml-diagram>` web
 * component rendered in the browser.
 *
 * ```js
 * // eleventy.config.js
 * import eleventyPlantUml from '@knowvah/eleventy-plugin-plantuml';
 *
 * export default function (eleventyConfig) {
 *   eleventyConfig.addPlugin(eleventyPlantUml, { theme: 'dark' });
 * }
 * ```
 *
 * Include the stylesheet (`@knowvah/eleventy-plugin-plantuml/style.css`). For
 * client-mode blocks, register the web component in your site's browser JS:
 *
 * ```js
 * import { definePlantUmlDiagram } from '@knowvah/eleventy-plugin-plantuml/client';
 * definePlantUmlDiagram();
 * ```
 */
import type { MarkdownIt } from 'markdown-it';
import {
  plantumlMarkdown,
  preloadPlantUml,
  type PlantUmlMarkdownOptions,
} from '@knowvah/plantuml-markdown-it';

export { parseFenceInfo } from '@knowvah/plantuml-markdown-it';
export type {
  PlantUmlMarkdownOptions,
  PlantUmlOptions,
  RenderMode,
  ThemeName,
} from '@knowvah/plantuml-markdown-it';

/** Install the PlantUML fence renderer onto a markdown-it instance. */
export function installPlantUmlFence(
  md: MarkdownIt,
  options: PlantUmlMarkdownOptions = {},
): void {
  plantumlMarkdown(md, options);
}

/**
 * Minimal structural view of Eleventy's config — avoids depending on
 * `@11ty/eleventy`'s types, which are an optional peer.
 */
interface EleventyConfig {
  amendLibrary(name: 'md', callback: (md: MarkdownIt) => void): void;
  /** Eleventy 3.0+. Async-capable, and runs before the markdown renderer. */
  addPreprocessor?(
    name: string,
    extensions: string,
    callback: (data: unknown, content: string) => unknown,
  ): void;
}

/**
 * Eleventy plugin. Register with
 * `eleventyConfig.addPlugin(eleventyPlantUml, options)`.
 *
 * Two hooks, because rendering a diagram is asynchronous but markdown-it's
 * fence rule is not:
 *
 * - `amendLibrary` installs the sync fence rule.
 * - `addPreprocessor` runs first, asynchronously, and renders every fence into
 *   the shared cache that the fence rule then reads.
 *
 * On Eleventy 2.x there is no `addPreprocessor`, so the preload step is skipped
 * and build-mode fences fall back to the client component — diagrams still
 * appear, but they render in the browser and `!include` will not resolve.
 * Eleventy 3.0+ is required for true build-time rendering.
 */
export default function eleventyPlantUml(
  eleventyConfig: EleventyConfig,
  options: PlantUmlMarkdownOptions = {},
): void {
  let library: MarkdownIt | undefined;

  eleventyConfig.amendLibrary('md', (md) => {
    library = md;
    plantumlMarkdown(md, options);
  });

  eleventyConfig.addPreprocessor?.(
    'plantuml',
    'md,markdown',
    async (_data: unknown, content: string) => {
      if (library !== undefined) {
        await preloadPlantUml(library, content, options);
      }
      // Returning the content unchanged: this hook exists to warm the render
      // cache, not to rewrite the page.
      return content;
    },
  );
}
