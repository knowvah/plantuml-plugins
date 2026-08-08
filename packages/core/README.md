# @knowvah/plantuml-core

Framework-agnostic PlantUML → SVG render logic, powered by the pure-TypeScript
[`@knowvah/plantuml-ts`](https://github.com/sseely/plantuml-ts). Every adapter in
[plantuml-plugins](../..) is a thin shell around this package.

> **Not published.** All three entry points are implemented and tested; nothing
> here is on npm. See the [workspace prerequisite](../../README.md#prerequisite-the-engine-is-not-published).

## Entry points

| Import | Environment | Notes |
| --- | --- | --- |
| `@knowvah/plantuml-core` | Node | Async. Resolves `!include` from the filesystem. Owns `onError`. |
| `@knowvah/plantuml-core/browser` | Browser | No Node built-ins. Sync — every diagram type implements `layoutSync`. |
| `@knowvah/plantuml-core/element` | Browser | The `<plantuml-diagram>` custom element. |

## Why this package exists

`@knowvah/plantuml-ts` **never throws**, and never renders a readable error. Its
three most common failure inputs fail silently instead:

| Input | What the engine returns |
| --- | --- |
| source with no `@start…` directive | PlantUML's "Welcome" placeholder diagram |
| `!include <C4/…>` with no store configured | PlantUML's "Welcome" placeholder diagram |
| a syntax error inside `@startuml`/`@enduml` | a structurally valid, invisible 0×0 SVG |

All three embed into a page without complaint and render as either the wrong
diagram or nothing at all. So core does **pre-flight validation and post-render
sniffing** rather than passing engine output straight through:

- no `@start…` directive → auto-wrap in `@startuml`/`@enduml`, *before* rendering
- `!include` present with no store → error panel naming the include
- 0×0 result → error panel, "no output — likely a syntax error"
- Welcome placeholder detected → error panel (a backstop; auto-wrap should make
  it unreachable)

A Welcome or 0×0 SVG reaching a reader's page is a **defect**, and the tests
assert against it directly, using engine output captured verbatim.

## Fence syntax

Language `plantuml`, aliases `puml` and `uml`. Per-fence options are
space-separated in the info-string:

| Option | Effect |
| --- | --- |
| `theme=dark` \| `sketchy` \| `monochrome` | Override the configured theme |
| `client` | Render in the browser on mount |
| `build` | Render to inline SVG at build time |
| `no-render` | Leave the fence as syntax-highlighted source |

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
