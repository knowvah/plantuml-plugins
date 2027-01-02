# @knowvah/plantuml-react

`<PlantUmlDiagram>` — render PlantUML to SVG in a React app, powered by the
pure-TypeScript [`@knowvah/plantuml-engine`](https://github.com/knowvah/plantuml-engine).
No server, no Java, no `plantuml.jar`.

```tsx
import { PlantUmlDiagram } from '@knowvah/plantuml-react';
import '@knowvah/plantuml-react/style.css';

<PlantUmlDiagram source={'@startuml\nAlice -> Bob: hello\n@enduml'} theme="dark" />;
```

Rendering is **synchronous** — every diagram type implements `layoutSync` — so
there is no loading state, no flash of empty content, and the component works
under SSR as well as in the browser. Renders are memoized on the props that
affect output, so re-rendering a parent does not re-render the diagram.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `source` | `string` | — | PlantUML source. Auto-wrapped in `@startuml`/`@enduml` when bare. |
| `theme` | `'default' \| 'dark' \| 'sketchy' \| 'monochrome'` | `'default'` | |
| `className` | `string` | `'plantuml-diagram'` | Error panel uses `<class>-error` |
| `includeStore` | `Record<string, string>` | — | Pre-resolved includes; see below |
| `elk` | `ElkBackend` | — | Needed for `!pragma layout elk`; see below |

## `!include` needs a store

Client-side rendering is synchronous and therefore cannot fetch. Without an
`includeStore`, a source using `!include` renders an **error panel naming the
path** — not a wrong diagram, and not a blank box.

Keys are the include target exactly as written in the directive, brackets
included for the stdlib form. A relative include inside an included file is keyed
from the diagram's folder instead: `b.puml` named in `lib/a.puml` is `lib/b.puml`.

```tsx
<PlantUmlDiagram
  source={'@startuml\n!include shared.puml\n@enduml'}
  includeStore={{ 'shared.puml': 'Alice -> Bob' }}
/>
```

Pass a stable object reference (module constant, or `useMemo`) — a fresh object
literal on every render defeats memoization.

For diagrams with includes you do not want to pre-resolve, render at build time
instead, through one of the site-generator adapters.

## ELK layout

A diagram with `!pragma layout elk` renders an error panel until you load ELK and
pass it in. Load it once, and only if you have such diagrams, because it is large:

```tsx
import { useEffect, useState } from 'react';
import { PlantUmlDiagram, loadElk, type ElkBackend } from '@knowvah/plantuml-react';

function ElkDiagram({ source }: { source: string }) {
  const [elk, setElk] = useState<ElkBackend>();
  useEffect(() => {
    void loadElk().then(setElk);
  }, []);
  return elk ? <PlantUmlDiagram source={source} elk={elk} /> : null;
}
```

## Errors are the output, not an exception

The underlying `renderDiagram` never throws; a bad diagram comes back as
error-panel markup, which this component renders. Do not wrap it in an error
boundary expecting to catch render failures — there is nothing to catch, and a
boundary would only hide the panel.

## Styling

`style.css` is optional. It sets the wrapper to scroll horizontally on overflow
and styles the error panel using CSS custom properties
(`--plantuml-error-border`, `--plantuml-error-bg`,
`--plantuml-error-code-bg`), so it inherits your theme instead of fighting it.

## License

[MIT](LICENSE) © 2026 Scott Seely
