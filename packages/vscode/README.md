# plantuml-vscode

PlantUML in VS Code — syntax highlighting, a live split preview, and diagrams in
the built-in Markdown preview. No Java, no `plantuml.jar`, no Graphviz, no
server round-trip.

Private: this extension is not published to the Marketplace.

## Features

| | |
| --- | --- |
| `.puml` `.iuml` `.plantuml` `.pu` | Syntax highlighting and folding on `@start…`/`@end…` |
| **PlantUML: Open Preview to the Side** | Live SVG preview that follows edits |
| Markdown preview | ` ```plantuml ` fences render as diagrams |

## Settings

| Setting | Default | |
| --- | --- | --- |
| `plantuml.preview.renderTimeoutSeconds` | `60` | Abort a diagram that will not terminate |
| `plantuml.preview.theme` | `default` | `default`, `dark`, `sketchy`, `monochrome` |

There is no engine setting — PlantUML has no analogue to Graphviz's layout
engines.

Both are read **per render**, so changing one takes effect on the next preview
without reloading the window.

## The editor cannot hang

Rendering runs in a worker thread with a timeout. A pathological diagram is
killed with `worker.terminate()` and reported as a timeout in the preview; the
editor stays responsive throughout. A synchronous render on the extension host
could not be interrupted — which is the whole reason for the thread.

A failed render always produces a visible error panel. A blank preview would be
indistinguishable from a broken extension, so it is treated as a defect and
tested against directly.

## Markdown preview limitations

VS Code's Markdown preview gives extensions no asynchronous hook and runs no
extension JavaScript, so fences there render **synchronously**. Two consequences:

- A fence with several `@startuml` blocks shows the first and appends a note
  saying how many were skipped.
- `!include` does not resolve, and surfaces as an error panel naming the
  include rather than as a wrong diagram.

The `.puml` preview and the static-site plugins have neither limitation.

## Develop

```bash
pnpm --filter plantuml-vscode build   # dist/extension.js + dist/render-worker.js
pnpm --filter plantuml-vscode test
```

## License

[MIT](LICENSE) © 2026 Scott Seely
