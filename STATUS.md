# Project status

Where this repo stands, what is verified, and what to pick up next. Written at
the end of the monorepo bootstrap (2026-08-08), and updated for version 0.2.0 of
the VS Code extension (2026-12-30).

## Next

The epic is [#21](https://github.com/knowvah/plantuml-plugins/issues/21): bring
the editor features of the DOT plugins to PlantUML.

| | |
| --- | --- |
| Done | VS Code: error marks and an explorer for large diagrams, in version 0.2.0. The plan and its decisions are in [plans/vscode-explorer](plans/vscode-explorer/README.md) |
| [#24](https://github.com/knowvah/plantuml-plugins/issues/24) | Publish 0.2.0, see [CONTRIBUTING.md](CONTRIBUTING.md#releasing-the-vs-code-extension) |
| [#25](https://github.com/knowvah/plantuml-plugins/issues/25) | The JetBrains plugin: the same explorer, and rendering that can be stopped |
| [#26](https://github.com/knowvah/plantuml-plugins/issues/26) | Completion, outline, navigation, hover and colors, in both editors |

## State: complete and green

Nine packages, all implemented and gated. Last verified 2026-12-30 on
Node v25.2.1 and pnpm 10.34.5.

```bash
pnpm install
pnpm -r build                    # exit 0
pnpm -r test                     # exit 0 — 537 tests across 9 packages
pnpm -r typecheck                # exit 0
pnpm --filter plantuml-vscode test:vscode   # exit 0 — in a real VS Code, oldest and latest
cd packages/jetbrains
./gradlew test buildPlugin       # exit 0
```

Run them all before pushing. CI runs everything but the Gradle build.

## Verified end to end

One C4 fixture — `!include <C4/C4_Context.puml>` — rendered through each host's
own entry point, each producing the diagram with no placeholder, no invisible
SVG and no error panel:

| Host | Verified how |
| --- | --- |
| markdown-it | `plantumlMarkdown` + `preloadPlantUml` |
| Eleventy | plugin driven through `amendLibrary` + `addPreprocessor` |
| VitePress | `withPlantUml`'s markdown hook + its Vite preload plugin |
| Docusaurus | `remarkPlantUml` over a real remark-mdx tree |
| React | `<PlantUmlDiagram>` with a pre-resolved `includeStore` |
| JetBrains — Markdown preview | manually, in `./gradlew runIde` |
| JetBrains — `.puml` split editor | manually, rendering [examples/aws-offline.puml](examples/aws-offline.puml) with six `awslib14` includes resolved offline |

React needs the `includeStore` because a synchronous client-side render cannot
fetch; without one it shows an error panel naming the include, never a wrong
diagram. See [its README](packages/react#include-needs-a-store).

## Not yet verified

All in the JetBrains plugin, all needing a running IDE (`./gradlew runIde`):

1. the 300 ms debounced re-render while typing in a `.puml` file;
2. the error panel for deliberately broken source, in both surfaces;
3. `!include` inside a **Markdown** fence — a different mechanism from the
   `.puml` path, and the one with the reopen-after-adding limitation below;
4. the no-JCEF fallback message, which needs a runtime without JCEF.

Everything below the JCEF boundary is unit-tested: the shipped bundle and bridge
under jsdom, the generated page and its JS escaping, include resolution, and the
file-type claim.

## Open follow-ups

1. **The eager stdlib bundles do not resolve in JetBrains.** The vendored zip
   carries `awslib14` and `tupadr3` only, so `<C4/…>`, `<archimate/…>` and the
   rest render an error panel in the IDE while working in the four build-time
   hosts. They reach core as lazily-imported JS modules, and a synchronous JCEF
   render cannot await an import. Closing it means emitting zip entries from
   `stdlib/generated/*.js` (only `bootstrap1.13.1` ships raw assets), giving
   `StdlibAssetStore` case-insensitive lookup (those modules key files
   lowercase, sources write `<C4/C4_Context.puml>`), and absorbing ~2.9 MB of
   growth. *Owner: Scott — this area of the engine is being reworked.*
2. **Markdown preview include staleness.** Preview scripts load once, so an
   `!include` added to a fence after the preview is open resolves only after
   reopening it. A live fix means `bridge.js` speaking the Markdown preview's
   `BrowserPipe` — host-specific coupling that file currently avoids.
3. **`@knowvah/plantuml-engine` reports failures only as SVGs.** A syntax error, a
   missing or unclosed `@start…` block, and `!include` with no store all come back
   as an image, so core recognizes them by their text. A structured result
   upstream would remove that coupling. The measurers are also unexported.
4. **Build-vs-client geometry.** Node measures with `FormulaMeasurer`, browsers
   with `CanvasMeasurer`, so the same source differs slightly between build-time
   and client-side rendering. The real fix is a `deterministicMeasurer` flag
   upstream. Tests here assert structure, never pixels.
5. **Publishing.** The engine is on npm, so nothing outside this repo blocks
   publishing the adapters and plugins. The VS Code extension and
   `@knowvah/plantuml-core` have a release workflow, which the adapter packages
   can join; the JetBrains plugin has none yet. See
   [CONTRIBUTING.md](CONTRIBUTING.md#releasing-the-npm-packages).

## Picking this up on another machine

Two things are machine-local and not in git:

| What | Why | Fix |
| --- | --- | --- |
| `packages/jetbrains/local.properties` | points the Gradle build at an installed IDE | [packages/jetbrains/README.md](packages/jetbrains/README.md#build-against-an-installed-ide) — without it the build downloads a ~1.2 GB platform |
| `.agent-notes/` | gitignored session notes | Not required to build or test; the durable content is this file and `plans/` |

Regenerate the two committed artifacts after changing core, or the Gradle build
will fail on their hash sidecars:

```bash
pnpm --filter plantuml-jetbrains run bundle        # plantuml-bundle.js
pnpm --filter plantuml-jetbrains run build:assets  # stdlib-assets.zip
```
