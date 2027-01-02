# @knowvah/vitepress-plugin-plantuml

Render PlantUML fenced code blocks in [VitePress](https://vitepress.dev/) — to
inline SVG at build time, so pages ship with no client JavaScript and no flash
of unrendered code.

```ts
// docs/.vitepress/config.ts
import { defineConfig } from 'vitepress';
import { withPlantUml } from '@knowvah/vitepress-plugin-plantuml';

export default withPlantUml(defineConfig({ title: 'My Docs' }), {
  theme: 'dark',
});
```

`withPlantUml` composes: it preserves any existing `markdown.config` hook and
appends to any existing Vite plugins, so
`withPlantUml(withMermaid(defineConfig({ … })))` works.

## Use the space-separated option form, never braces

````markdown
```plantuml theme=dark
@startuml
Alice -> Bob: hello
@enduml
```
````

VitePress reserves `{…}` in fence info for **line highlighting** and strips it
before any plugin sees the info-string. Options written as
` ```plantuml{theme=dark} ` are silently discarded. Always use spaces.

`puml` and `uml` are aliases. Options: `theme=dark | sketchy | monochrome`,
`client`, `build`, `no-render`. There is no `engine=` — PlantUML has no analogue
to Graphviz's layout engines.

## How build-time rendering works

markdown-it's fence rule is synchronous; rendering is not. So the plugin
installs two things:

- `markdown.config` — the synchronous fence rule.
- a Vite plugin with `enforce: 'pre'` — renders every fence into a shared cache
  before VitePress's own markdown-to-Vue transform runs.

`enforce: 'pre'` is load-bearing. Without it the cache would still be cold when
VitePress renders, and fences would fall back to client mode.

## Client mode

```ts
// .vitepress/theme/index.ts
import DefaultTheme from 'vitepress/theme';
import { definePlantUmlDiagram } from '@knowvah/vitepress-plugin-plantuml/client';
import '@knowvah/vitepress-plugin-plantuml/style.css';

export default {
  extends: DefaultTheme,
  enhanceApp() {
    if (!import.meta.env.SSR) definePlantUmlDiagram();
  },
};
```

Client-mode diagrams with `!pragma layout elk` need ELK, which is large and so
not loaded by default. Import `loadElk` as well, and replace `enhanceApp`:

```ts
async enhanceApp() {
  if (import.meta.env.SSR) return;
  definePlantUmlDiagram('plantuml-diagram', { elk: await loadElk() });
},
```

## Without VitePress

The `markdown.config` fragment and the raw fence installer are exported
separately, so the renderer is usable in any markdown-it pipeline:

```ts
import { installPlantUmlFence, preloadPlantUml } from '@knowvah/vitepress-plugin-plantuml/markdown-it';
```

## License

[MIT](LICENSE) © 2026 Scott Seely
