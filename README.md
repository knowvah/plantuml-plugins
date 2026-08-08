# plantuml-plugins

Render [PlantUML](https://plantuml.com/) diagrams in static-site generators,
editors and IDEs, powered by the pure-TypeScript **`@knowvah/plantuml-ts`** — at
build time (inline SVG, zero client JS) or client-side. No Java, no server, no
`plantuml.jar`.

A pnpm workspace. The framework-agnostic render logic lives in one place; each
generator gets a thin adapter package, and app frameworks get a component.

> **Nothing here is published** — not to npm, the VS Code Marketplace, or the
> JetBrains Marketplace. See
> [Prerequisite](#prerequisite-the-engine-is-not-published) before running
> `pnpm install`.

| Package | Target | Status |
| --- | --- | --- |
| [`@knowvah/plantuml-core`](packages/core) | — (shared render + parse + browser + `<plantuml-diagram>` element) | ✅ |
| [`@knowvah/plantuml-markdown-it`](packages/markdown-it) | any markdown-it host | ✅ |
| [`@knowvah/eleventy-plugin-plantuml`](packages/eleventy) | Eleventy (markdown-it) | ✅ |
| [`@knowvah/vitepress-plugin-plantuml`](packages/vitepress) | VitePress (markdown-it) | ✅ |
| [`@knowvah/docusaurus-plugin-plantuml`](packages/docusaurus) | Docusaurus (MDX/remark) | ✅ |
| [`@knowvah/plantuml-react`](packages/react) | React apps (`<PlantUmlDiagram>`) | ✅ |
| [`plantuml-vscode`](packages/vscode) | VS Code editor | ✅ |
| [`plantuml-jetbrains`](packages/jetbrains) | IntelliJ IDEA & other JetBrains IDEs | ✅ |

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

## Prerequisite: the engine is not published

`@knowvah/plantuml-ts` and `@knowvah/plantuml-stdlib*` are **not on npm**. This
workspace resolves them with `link:` to a sibling working copy, which must be
checked out **and built** — `pnpm install` fails otherwise.

```bash
git clone https://github.com/sseely/plantuml-ts.git  # sibling of this repo
cd plantuml-ts
npm install && npm run build                          # produces dist/plantuml-ts.js
```

The sibling repo must sit at `../plantuml-ts` relative to this one. Full detail,
including how to verify the build output, is in
[CONTRIBUTING.md](CONTRIBUTING.md#the-engine-is-not-published).

## Develop

```bash
pnpm install
pnpm -r build      # build every package — do this first
pnpm -r test       # test every package
pnpm -r typecheck
```

Build before typecheck/test: the adapter packages resolve
`@knowvah/plantuml-core`'s types through its `exports` → `dist/*.d.ts`, which do
not exist on a clean checkout.

The JetBrains plugin builds separately, with Gradle:

```bash
cd packages/jetbrains && ./gradlew buildPlugin
```

## Releasing

Nothing is published in v1 — no npm, no Marketplace, no CI. Releases arrive once
`@knowvah/plantuml-ts` publishes and the `link:` dependency can become a real
semver range.

## License

[MIT](LICENSE) © 2026 Scott Seely
