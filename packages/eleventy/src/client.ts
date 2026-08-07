/**
 * Client entry for Eleventy client-mode blocks. Re-exports the
 * `<plantuml-diagram>` web component registration from
 * `@knowvah/plantuml-core/element`. Import and call it once in your site's
 * browser JavaScript:
 *
 * ```js
 * import { definePlantUmlDiagram } from '@knowvah/eleventy-plugin-plantuml/client';
 * definePlantUmlDiagram();
 * ```
 */
export {
  definePlantUmlDiagram,
  PlantUmlDiagramElement,
} from '@knowvah/plantuml-core/element';
