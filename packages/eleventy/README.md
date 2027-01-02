# @knowvah/eleventy-plugin-plantuml

Render PlantUML fenced code blocks in [Eleventy](https://www.11ty.dev/) — to
inline SVG at build time, or to a client-rendered web component.

```js
// eleventy.config.js
import eleventyPlantUml from '@knowvah/eleventy-plugin-plantuml';

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(eleventyPlantUml, { theme: 'dark' });
}
```

Include the stylesheet: `@knowvah/eleventy-plugin-plantuml/style.css`.

## Eleventy 3.0+ for build-time rendering

The plugin registers two hooks, because rendering a diagram is asynchronous
while markdown-it's fence rule is not:

| Hook | Does |
| --- | --- |
| `amendLibrary('md', …)` | Installs the synchronous fence rule |
| `addPreprocessor(…)` | Runs first, asynchronously, rendering every fence into the shared cache |

`addPreprocessor` arrives in **Eleventy 3.0**. On 2.x the plugin still works,
but build-mode fences fall back to the `<plantuml-diagram>` client component:
diagrams appear, rendered in the browser, and `!include` will not resolve.

## Fence syntax

````markdown
```plantuml
@startuml
Alice -> Bob: hello
@enduml
```
````

`puml` and `uml` are aliases. Options are space-separated: `theme=dark |
sketchy | monochrome`, `client`, `build`, `no-render`. There is no `engine=`.

## Client mode

```js
import { definePlantUmlDiagram } from '@knowvah/eleventy-plugin-plantuml/client';
definePlantUmlDiagram();
```

Client-mode diagrams with `!pragma layout elk` need ELK, which is large and so
not loaded by default:

```js
import { definePlantUmlDiagram, loadElk } from '@knowvah/eleventy-plugin-plantuml/client';
definePlantUmlDiagram('plantuml-diagram', { elk: await loadElk() });
```

## Options

Everything `@knowvah/plantuml-markdown-it` accepts: `renderLanguage`, `aliases`,
`mode`, `theme`, `wrapperClass`, `onError`, `basePath`, `emitClient`.

`onError: 'throw'` fails the build on the first bad diagram; the default
`'panel'` emits a visible error box and continues.

## License

[MIT](LICENSE) © 2026 Scott Seely
