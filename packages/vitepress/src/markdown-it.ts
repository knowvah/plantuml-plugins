/**
 * The markdown-it half, re-exported so the fence renderer stays usable without
 * VitePress installed — in a plain markdown-it pipeline, a test, or another
 * host entirely.
 */
import type { MarkdownIt } from 'markdown-it';
import {
  plantumlMarkdown,
  type PlantUmlMarkdownOptions,
} from '@knowvah/plantuml-markdown-it';

export {
  clearPlantUmlCache,
  parseFenceInfo,
  plantumlMarkdown,
  preloadPlantUml,
} from '@knowvah/plantuml-markdown-it';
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
