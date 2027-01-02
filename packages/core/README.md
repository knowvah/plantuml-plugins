# @knowvah/plantuml-core

Framework-agnostic PlantUML → SVG render logic, powered by the pure-TypeScript
[`@knowvah/plantuml-engine`](https://github.com/knowvah/plantuml-engine). Every adapter in
[plantuml-plugins](https://github.com/knowvah/plantuml-plugins) is a thin shell around this package.

## Install

```bash
npm install @knowvah/plantuml-core
```

It needs Node 22 or later, and is ESM only. The engine and the standard library
come with it.

In Node, at build time:

```js
import { renderPlantUmlHtml } from '@knowvah/plantuml-core';

const html = await renderPlantUmlHtml('Alice -> Bob: hello');
```

In a page, through a bundler:

```js
import { renderDiagram } from '@knowvah/plantuml-core/browser';

document.body.innerHTML = renderDiagram('Alice -> Bob: hello');
```

## Entry points

| Import | Environment | Notes |
| --- | --- | --- |
| `@knowvah/plantuml-core` | Node | Async. Resolves `!include` from the filesystem. Owns `onError`. |
| `@knowvah/plantuml-core/browser` | Browser | No Node built-ins. Sync — every diagram type implements `layoutSync`. |
| `@knowvah/plantuml-core/element` | Browser | The `<plantuml-diagram>` custom element. |

## Why this package exists

`@knowvah/plantuml-engine` **never throws**. A failure comes back as an SVG that
looks like a successful render:

| Input | What `renderSync` returns |
| --- | --- |
| source with no `@start…` directive | an image reading "No valid @start/@end found…" |
| a block that is never closed | an image reading "@startuml without @enduml" |
| an empty `@startuml`/`@enduml` block | PlantUML's "Welcome" placeholder diagram |
| a syntax error, or an `!include` with no store | PlantUML's error report, drawn as a diagram |

(For the first two, `renderAll` returns no SVG at all.) All of these embed into a
page without complaint. So core does **pre-flight validation and post-render
sniffing** rather than passing engine output straight through:

- no `@start…` directive → auto-wrap in `@startuml`/`@enduml`, *before* rendering
- `!include` present with no store → error panel naming the include
- error report, or a missing or unclosed block → error panel with the engine's own
  complaint
- `!pragma layout elk` in the browser without [ELK](#elk-layout) → error panel saying so
- Welcome placeholder → error panel
- 0×0 result → error panel (a backstop; current engines no longer return one)

Any of these SVGs reaching a reader's page is a **defect**, and the tests
assert against it directly, using engine output captured verbatim.

## ELK layout

A diagram with `!pragma layout elk` is laid out by ELK instead of Graphviz. In
Node this works by itself. In the browser, rendering is synchronous and cannot
wait for ELK to load, so load it first and pass it in:

```js
import { loadElk, renderDiagram } from '@knowvah/plantuml-core/browser';

const elk = await loadElk();
document.body.innerHTML = renderDiagram(source, { elk });
```

ELK comes with the engine, so there is nothing more to install. It is large, and
a bundler that splits code only loads it when `loadElk` is called. Diagrams
without the pragma ignore it.

| You use | Do this |
| --- | --- |
| `<plantuml-diagram>`, also in VitePress and Eleventy | `definePlantUmlDiagram('plantuml-diagram', { elk: await loadElk() })` |
| `<PlantUmlDiagram>` in React or Docusaurus | Pass the [`elk` prop](https://github.com/knowvah/plantuml-plugins/tree/main/packages/react#elk-layout) |
| `renderDiagramXdot` | Pass `elk` as for `renderDiagram` |

Import `loadElk` from where you import the component.

## A diagram as a graph

`renderDiagramXdot`, in `@knowvah/plantuml-core/browser`, gives the first diagram
of a source as xdot, one result per page: DOT text with positions and drawing
steps, for a graph viewer. Each result is one of these:

| `kind` | Meaning |
| --- | --- |
| `graph` | The xdot, with the number of nodes and edges |
| `unsupported` | This diagram is not drawn as a graph, such as Gantt or JSON |
| `error` | The message, the line in your source if known, and a `reason`: `source`, `include`, or `internal` for a fault of the engine |

## Fence syntax

Language `plantuml`, aliases `puml` and `uml`. Per-fence options are
space-separated in the info-string:

| Option | Effect |
| --- | --- |
| `theme=dark` \| `sketchy` \| `monochrome` | Override the configured theme |
| `client` | Render in the browser on mount |
| `build` | Render to inline SVG at build time |
| `no-render` | Leave the fence as syntax-highlighted source |

A diagram's own `!theme`, `skinparam` and `<style>` lines win over the theme.

There is no `engine=` option — PlantUML has no analogue to Graphviz's layout
engines.

> Use the space-separated form, not `{…}`. VitePress reserves curly braces in
> fence info for line highlighting and strips them before a plugin sees them.

## Build-time and client-side geometry differ

Node renders through `FormulaMeasurer`, the browser through `CanvasMeasurer`.
Neither is exported by the engine, and supplying `options.measurer` overrides
*all* diagram types — including the description diagram's jar-calibrated
measurer. So the same source produces slightly different geometry at build time
than in the browser.

Core exposes a `measurer` passthrough and documents the divergence rather than
papering over it. Tests here assert on **structure** — element counts, presence
of text — never on pixel values.

## License

[MIT](LICENSE) © 2026 Scott Seely
