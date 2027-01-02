/**
 * `<PlantUmlDiagram>` — a React component that renders PlantUML to SVG via
 * `@knowvah/plantuml-core/browser`.
 *
 * ```tsx
 * import { PlantUmlDiagram } from '@knowvah/plantuml-react';
 * import '@knowvah/plantuml-react/style.css';
 *
 * <PlantUmlDiagram source={'@startuml\nAlice -> Bob\n@enduml'} theme="dark" />
 * ```
 *
 * Rendering is synchronous — every diagram type implements `layoutSync` — so
 * there is no loading state and no flash of empty content, and the component
 * works under SSR as well as in the browser.
 *
 * `renderDiagram` never throws: it returns error-panel markup for a bad diagram
 * (D2). That markup is rendered as-is. There is deliberately no second error
 * path and no error boundary here — one would only hide the panel that is
 * already the designed output.
 */
import React, { useMemo } from 'react';
import { renderDiagram, type ElkBackend } from '@knowvah/plantuml-core/browser';
// Type-only, and therefore erased at compile time — no Node built-in reaches
// the browser bundle. Core's `./browser` entry does not re-export ThemeName,
// and this package may not modify core to make it do so.
import type { ThemeName } from '@knowvah/plantuml-core';

export type { ThemeName } from '@knowvah/plantuml-core';
export { loadElk, type ElkBackend } from '@knowvah/plantuml-core/browser';

export interface PlantUmlDiagramProps {
  /** PlantUML source. Auto-wrapped in `@startuml`/`@enduml` when bare. */
  source: string;
  /** Diagram theme. Default `"default"`. */
  theme?: ThemeName;
  /** Wrapper CSS class. Default `"plantuml-diagram"`; the error panel uses
   * `<class>-error`. */
  className?: string;
  /**
   * Pre-resolved includes, keyed by the target exactly as written in the
   * directive. Client-side rendering is synchronous and cannot fetch, so this
   * is the only way `!include` resolves in the browser; without it, a source
   * using `!include` renders an error panel naming the path.
   */
  includeStore?: Record<string, string>;
  /**
   * The result of `await loadElk()`. Diagrams with `!pragma layout elk` need it,
   * and render an error panel without it.
   */
  elk?: ElkBackend;
}

export function PlantUmlDiagram({
  source,
  theme = 'default',
  className = 'plantuml-diagram',
  includeStore,
  elk,
}: PlantUmlDiagramProps): React.ReactElement {
  const html = useMemo(
    () => renderDiagram(source, { theme, wrapperClass: className, includeStore, elk }),
    [source, theme, className, includeStore, elk],
  );

  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export default PlantUmlDiagram;
