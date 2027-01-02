# @knowvah/docusaurus-plugin-plantuml

Render PlantUML code blocks in [Docusaurus](https://docusaurus.io/) — to inline
SVG at build time (so it lands in the SSR'd HTML with no client JS), or to a
React component rendered in the browser.

```ts
// docusaurus.config.ts
import remarkPlantUml from '@knowvah/docusaurus-plugin-plantuml';

export default {
  presets: [
    ['classic', {
      docs: { remarkPlugins: [[remarkPlantUml, { theme: 'dark' }]] },
    }],
  ],
};
```

Import the stylesheet: `@knowvah/docusaurus-plugin-plantuml/style.css`.

## This one is a remark plugin, not a markdown-it plugin

Docusaurus parses MDX with remark, so this package walks an mdast tree rather
than overriding a fence rule. It consumes `@knowvah/plantuml-core` directly and
does **not** depend on `@knowvah/plantuml-markdown-it` — wrong parser.

That makes it the simplest host of the set: a remark transformer may be async,
so the renderer is awaited directly. There is no preload step and no cache —
those exist elsewhere only to work around markdown-it's synchronous fence rule.

## Multi-block fences

A fence containing several `@startuml` blocks becomes several elements — every
block is rendered, not just the first. This is the one host where that comes for
free.

## Fence syntax

````markdown
```plantuml
@startuml
Alice -> Bob: hello
@enduml
```
````

`puml` and `uml` are aliases. Options are space-separated: `theme=dark |
sketchy | monochrome`, `client`, `build`, `no-render`.

## Client mode

Client-mode blocks emit `<PlantUmlDiagram>`, which MDX resolves from your
components map:

```tsx
// src/theme/MDXComponents.tsx
import MDXComponents from '@theme-original/MDXComponents';
import { PlantUmlDiagram } from '@knowvah/docusaurus-plugin-plantuml/client';

export default { ...MDXComponents, PlantUmlDiagram };
```

Client-mode diagrams with `!pragma layout elk` need ELK, which is large and so
not loaded by default. Register a component that loads it and passes it on, as in
the [React package](../react#elk-layout). `loadElk` is exported here too.

## Options

`renderLanguage`, `aliases`, `mode`, `theme`, `wrapperClass`, `onError`,
`basePath`. `onError: 'throw'` fails the build on the first bad diagram; the
default `'panel'` emits a visible error element and continues.

## License

[MIT](LICENSE) © 2026 Scott Seely
