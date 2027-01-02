/**
 * Client entry for Docusaurus client-mode blocks. Register it in
 * `src/theme/MDXComponents.tsx` so MDX can resolve the `<PlantUmlDiagram>`
 * element this plugin emits:
 *
 * ```tsx
 * import MDXComponents from '@theme-original/MDXComponents';
 * import { PlantUmlDiagram } from '@knowvah/docusaurus-plugin-plantuml/client';
 *
 * export default { ...MDXComponents, PlantUmlDiagram };
 * ```
 */
export { PlantUmlDiagram, loadElk, default } from '@knowvah/plantuml-react';
export type { ElkBackend, PlantUmlDiagramProps, ThemeName } from '@knowvah/plantuml-react';
