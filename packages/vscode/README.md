# PlantUML Preview & Syntax — VS Code extension

Syntax highlighting, a live preview, and diagrams in the built-in Markdown
preview for [PlantUML](https://plantuml.com/). Rendering happens inside VS Code:
no Java, no `plantuml.jar`, no Graphviz, no server.

## Features

| | |
| --- | --- |
| `.puml` `.iuml` `.plantuml` `.pu` | Syntax highlighting and folding on `@start…`/`@end…` |
| **PlantUML: Open Preview to the Side** | Live SVG preview that follows edits and draws every diagram in the file |
| `!include` | Local files, relative to the open file, and the built-in libraries below |
| Markdown preview | ` ```plantuml ` fences render as diagrams |

Open a PlantUML file and click the preview button in the editor title bar, or
run **PlantUML: Open Preview to the Side** from the Command Palette.

### Built-in libraries

These work offline in the preview, for example `!include <C4/C4_Context>`:
`C4`, `archimate`, `cloudinsight`, `cloudogu` and `bootstrap`.

Other PlantUML standard libraries, such as `awslib14` and `tupadr3`, are not
included, and neither are includes from a URL. The preview shows an error that
names the include.

## Settings

| Setting | Default | |
| --- | --- | --- |
| `plantuml.preview.renderTimeoutSeconds` | `60` | Abort a diagram that will not terminate |
| `plantuml.preview.theme` | `default` | `default`, `dark`, `sketchy`, `monochrome` |

There is no engine setting — PlantUML has no analogue to Graphviz's layout
engines.

Both are read **per render**, so changing one takes effect on the next preview
without reloading the window.

## Large or broken diagrams

Rendering runs in the background, so a slow diagram never freezes the editor. It
is stopped after `plantuml.preview.renderTimeoutSeconds`. If a diagram cannot be
drawn, the preview shows the error.

## Markdown preview limitations

VS Code's Markdown preview does not let an extension load files while it renders:

- A fence with several `@startuml` blocks shows the first and appends a note
  saying how many were skipped.
- `!include` does not resolve, and surfaces as an error panel naming the
  include rather than as a wrong diagram.

The `.puml` preview has neither limitation.

## License

[MIT](https://github.com/knowvah/plantuml-plugins/blob/main/packages/vscode/LICENSE)
© 2026 Scott Seely. The extension includes components under their own licenses,
listed in `THIRD_PARTY_NOTICES.txt` in the installed extension.
