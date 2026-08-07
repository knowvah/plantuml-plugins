# @knowvah/plantuml-markdown-it

markdown-it plugin: render PlantUML fenced code blocks to inline SVG at build
time, or to a client-rendered `<plantuml-diagram>` element. Shared by the
Eleventy, VitePress and VS Code adapters.

```js
import MarkdownIt from 'markdown-it';
import plantumlMarkdown, { preloadPlantUml } from '@knowvah/plantuml-markdown-it';

const md = new MarkdownIt().use(plantumlMarkdown, { wrapperClass: 'diagram' });

await preloadPlantUml(md, markdown);   // async: renders every fence
const html = md.render(markdown);      // sync: reads what preload cached
```

## Why the two calls

markdown-it's fence rule is **synchronous** — as is every `core` ruler step, so
there is no hook to await inside. Build-time rendering is **asynchronous**: it
has to be, to resolve `!include`, and multi-block fences need `renderAll`
(`renderSync` returns only the first `@startuml` block).

So rendering is split in two:

| Phase | Sync? | Does |
| --- | --- | --- |
| `preloadPlantUml(md, markdown, opts)` | async | Renders every matching fence, caches by exact source + the options that affect output |
| the fence rule | sync | Reads the cache |

**If you skip `preloadPlantUml`, nothing breaks.** A build-mode fence that
misses the cache emits the same `<plantuml-diagram>` element client mode uses,
so the diagram renders in the browser instead of at build time. The failure mode
is "rendered later", not "rendered wrong" — but you lose zero-JS output and
`!include` support, so hosts should preload.

Calling `preloadPlantUml` twice on the same document is free; the cache is
checked before rendering. Use `clearPlantUmlCache()` between builds in a
long-lived process.

## Fence syntax

````markdown
```plantuml
@startuml
Alice -> Bob: hello
@enduml
```
````

`puml` and `uml` are aliases. Options are space-separated in the info-string:

| Option | Effect |
| --- | --- |
| `theme=dark` \| `sketchy` \| `monochrome` | Override the configured theme |
| `client` | Emit `<plantuml-diagram>` instead of inline SVG |
| `build` | Force build-time rendering |
| `no-render` | Leave the fence as a normal code block |

There is no `engine=` — PlantUML has no analogue to Graphviz's layout engines.

> Use the space-separated form, not `{…}`. VitePress reserves curly braces in
> fence info for line highlighting.

## Options

| Option | Default | |
| --- | --- | --- |
| `renderLanguage` | `'plantuml'` | Info-string that triggers rendering |
| `aliases` | `['puml', 'uml']` | Additional triggering info-strings |
| `mode` | `'build'` | `'build'` or `'client'` |
| `theme` | `'default'` | |
| `wrapperClass` | `'plantuml-diagram'` | CSS class on the wrapper `<div>` |
| `onError` | `'panel'` | `'panel'` renders an error box; `'throw'` fails the build |
| `basePath` | — | Directory relative `!include` paths resolve against |
| `emitClient` | `<plantuml-diagram>` | Custom client-mode emitter |

Fences the plugin does not handle — a different language, or `no-render` — are
delegated to whatever `fence` rule was already installed, so the plugin composes
with syntax highlighting rather than replacing it.

## Client mode

Register the custom element once on the client:

```js
import { definePlantUmlDiagram } from '@knowvah/plantuml-core/element';
definePlantUmlDiagram();
```

## License

[MIT](LICENSE) © 2026 Scott Seely
