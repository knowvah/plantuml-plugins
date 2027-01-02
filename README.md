# plantuml-plugins

Render [PlantUML](https://plantuml.com/) diagrams in static-site generators,
editors and IDEs, powered by the pure-TypeScript **`@knowvah/plantuml-engine`** — at
build time (inline SVG, zero client JS) or client-side. No Java, no server, no
`plantuml.jar`.

A pnpm workspace. The framework-agnostic render logic lives in one place; each
generator gets a thin adapter package, and app frameworks get a component.

> **What you can install.** `@knowvah/plantuml-core` is on npm, like the engine
> and its stdlib packages. The VS Code extension publishes to the VS Code
> Marketplace and Open VSX; see [Releasing](#releasing). The other packages are
> not on npm or the JetBrains Marketplace yet.

| Package | Target | Status |
| --- | --- | --- |
| [`@knowvah/plantuml-core`](packages/core) | — (shared render + parse + browser + `<plantuml-diagram>` element) | ✅ |
| [`@knowvah/plantuml-markdown-it`](packages/markdown-it) | any markdown-it host | ✅ |
| [`@knowvah/eleventy-plugin-plantuml`](packages/eleventy) | Eleventy (markdown-it) | ✅ |
| [`@knowvah/vitepress-plugin-plantuml`](packages/vitepress) | VitePress (markdown-it) | ✅ |
| [`@knowvah/docusaurus-plugin-plantuml`](packages/docusaurus) | Docusaurus (MDX/remark) | ✅ |
| [`@knowvah/plantuml-markdown-cli`](packages/markdown-cli) | Markdown on GitHub (writes SVG files) | ✅ |
| [`@knowvah/plantuml-react`](packages/react) | React apps (`<PlantUmlDiagram>`) | ✅ |
| [`plantuml-vscode`](packages/vscode) | VS Code editor | ✅ |
| [`plantuml-jetbrains`](packages/jetbrains) | IntelliJ IDEA & other JetBrains IDEs | ✅ |

How the packages depend on each other. The adapters drawn through
`plantuml-markdown-it` or `plantuml-react` also import `plantuml-core` directly.

<!-- plantuml:begin -->
![Package dependencies](images/README.1.svg)

<details>
<summary>Diagram source</summary>

```plantuml
@startuml
title Package dependencies
left to right direction

component "eleventy-plugin-plantuml" as eleventy
component "vitepress-plugin-plantuml" as vitepress
component "plantuml-vscode" as vscode
component "docusaurus-plugin-plantuml" as docusaurus
component "plantuml-markdown-it" as mdit
component "plantuml-react" as react
component "plantuml-markdown-cli" as cli
component "plantuml-jetbrains" as jetbrains
component "plantuml-core" as core
component "plantuml-engine" as engine
component "plantuml-stdlib" as stdlib

eleventy --> mdit : fence rule
vitepress --> mdit : fence rule
vscode --> mdit : fence rule
docusaurus --> react : client component
mdit --> core : renders with
react --> core : renders with
cli --> core : renders with
jetbrains --> core : bundles
core --> engine : PlantUML to SVG
core --> stdlib : resolves !include
@enduml
```

</details>

<!-- plantuml:end -->

The four build-time hosts and React were checked end to end against one C4
fixture — `!include <C4/C4_Context.puml>` — and each produced the diagram, with
no placeholder and no invisible SVG. React reaches that result through a
pre-resolved `includeStore`, which is the only way `!include` can resolve
client-side; see [its README](packages/react#include-needs-a-store).

`plantuml-jetbrains` has been seen rendering in a running IDE — both the Markdown
preview and the `.puml` split editor, the latter resolving `awslib14` includes
offline. [STATUS.md](STATUS.md) records what is verified, what is not, and the
open follow-ups.

**Angular · Svelte · Solid · plain HTML:** use the framework-neutral
`<plantuml-diagram>` web component from `@knowvah/plantuml-core/element` — no
dedicated package needed.

## Fence syntax

````markdown
```plantuml
@startuml
Alice -> Bob: hello
@enduml
```
````

Aliases `puml` and `uml` work identically. Source without a `@start…` directive
is auto-wrapped in `@startuml`/`@enduml`. Per-fence options:
`theme=dark|sketchy|monochrome`, `client`, `build`, `no-render`.

## Develop

```bash
pnpm install
pnpm -r build      # build every package — do this first
pnpm -r test       # test every package
pnpm -r typecheck
pnpm diagrams      # refresh the SVGs shown in this repo's Markdown
```

Build before typecheck/test: the adapter packages resolve
`@knowvah/plantuml-core`'s types through its `exports` → `dist/*.d.ts`, which do
not exist on a clean checkout.

The JetBrains plugin builds separately, with Gradle:

```bash
cd packages/jetbrains && ./gradlew buildPlugin
```

## Releasing

`@knowvah/plantuml-core` is
[released to npm](CONTRIBUTING.md#releasing-the-npm-packages) by merging a
release PR. The VS Code extension is
[published by hand](CONTRIBUTING.md#releasing-the-vs-code-extension). The other
packages and the JetBrains plugin have no release process yet. CI runs build,
typecheck, test and a production dependency audit on every pull request.

## License

[MIT](LICENSE) © 2026 Scott Seely
