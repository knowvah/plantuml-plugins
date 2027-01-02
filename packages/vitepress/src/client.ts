/**
 * Client entry for VitePress client-mode blocks. Register the web component
 * once in your theme:
 *
 * ```ts
 * // .vitepress/theme/index.ts
 * import DefaultTheme from 'vitepress/theme';
 * import { definePlantUmlDiagram } from '@knowvah/vitepress-plugin-plantuml/client';
 *
 * export default {
 *   extends: DefaultTheme,
 *   enhanceApp() {
 *     if (!import.meta.env.SSR) definePlantUmlDiagram();
 *   },
 * };
 * ```
 */
export {
  definePlantUmlDiagram,
  loadElk,
  PlantUmlDiagramElement,
  type ElkBackend,
} from '@knowvah/plantuml-core/element';
