# PlantUML Preview & Syntax — VS Code extension

Syntax highlighting, a live preview, and diagrams in the built-in Markdown
preview for [PlantUML](https://plantuml.com/). Rendering happens inside VS Code:
no Java, no `plantuml.jar`, no Graphviz, no server.

## Features

| | |
| --- | --- |
| `.puml` `.iuml` `.plantuml` `.pu` | Syntax highlighting and folding on `@start…`/`@end…` |
| **PlantUML: Open Preview to the Side** | Live SVG preview that follows edits and draws every diagram in the file |
| `!include` | Local files, relative to the document, and the built-in libraries below |
| Markdown preview | ` ```plantuml ` blocks render as diagrams, with `!include` |

Open a PlantUML file and click the preview button in the editor title bar, or
run **PlantUML: Open Preview to the Side** from the Command Palette.

### Built-in libraries

These work offline in both previews, for example `!include <C4/C4_Context>`:
`C4`, `archimate`, `cloudinsight`, `cloudogu` and `bootstrap`.

Other PlantUML standard libraries, such as `awslib14` and `tupadr3`, are not
included, and neither are includes from a URL. The preview shows an error that
names the include.

## Settings

| Setting | Default | |
| --- | --- | --- |
| `plantuml.preview.renderTimeoutSeconds` | `60` | Abort a diagram that will not terminate |
| `plantuml.preview.theme` | `default` | `default`, `dark`, `sketchy`, `monochrome` |
| `plantuml.markdownPreview.enabled` | `true` | Draw `plantuml` blocks in the Markdown preview |

There is no engine setting — PlantUML has no analogue to Graphviz's layout
engines.

A changed setting takes effect on the next render, without reloading the window.

## With another PlantUML extension

This extension draws the `plantuml` blocks in the Markdown preview even if
another one, such as `jebbs.plantuml`, is installed. To leave them to that
extension, turn off `plantuml.markdownPreview.enabled`.

## Large or broken diagrams

The `.puml` preview renders in the background, so a slow diagram never freezes
the editor. It is stopped after `plantuml.preview.renderTimeoutSeconds`. If a
diagram cannot be drawn, the preview shows the error.

The Markdown preview draws diagrams as VS Code asks for them, without that time
limit. Put a very large diagram in its own `.puml` file. After changing an
included file, edit or refresh the Markdown preview to see it.

## License

[MIT](https://github.com/knowvah/plantuml-plugins/blob/main/packages/vscode/LICENSE)
© 2026 Scott Seely. The extension includes components under their own licenses,
listed in `THIRD_PARTY_NOTICES.txt` in the installed extension.
