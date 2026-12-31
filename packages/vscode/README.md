# PlantUML Preview & Syntax — VS Code extension

Syntax highlighting, error checking, a live preview, an explorer for large
diagrams, and diagrams in the built-in Markdown preview for
[PlantUML](https://plantuml.com/). Rendering happens inside VS Code:
no Java, no `plantuml.jar`, no Graphviz, no server.

## Features

| | |
| --- | --- |
| `.puml` `.iuml` `.plantuml` `.pu` | Syntax highlighting and folding on `@start…`/`@end…` |
| **PlantUML: Open Preview to the Side** | Live SVG preview that follows edits and draws every diagram in the file |
| Error marks | Syntax errors are marked in the editor and in the Problems panel while you type |
| **PlantUML: Open in Explorer** | Zoom, search, details and Focus for large diagrams |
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

## Error marks

PlantUML files are checked when you open them and when you pause typing. An
error is marked on its line, in the editor and in the Problems panel.

- A mark covers the whole line, and its text is the engine's: usually only
  "Syntax Error?".
- Each diagram gets one mark at most, because checking stops at the first error.
- An error inside an included file is marked on the `!include` line.
- Some errors only show in the preview: those in the body of `@startjson` and
  `@startyaml`, and mistakes in meaning, such as a name used twice.
- A file without an `@start…` line is not checked, because it may be meant for
  other files to include. PlantUML in Markdown files is not checked either.

To turn the marks off, set `plantuml.validate.enabled` to `false`.

## Exploring large diagrams

Run **PlantUML: Open in Explorer**, or click its button in the title bar of the
editor or the preview. If the file has several diagrams or pages, you pick one
from a list that starts with the one at the cursor. The extension also offers
the explorer when the preview runs out of time, once per file in each session.

- **Types:** sequence, class, object, component, deployment, use case, state and
  activity diagrams. The others, and diagrams with `!pragma layout elk`, only
  show in the preview.
- **Search** for a name with the button in the corner, and pick a match to see
  its details. **Focus** keeps detail around one part and merges the rest.
- **A large layout can take minutes.** The explorer shows the time it has taken,
  and **Cancel** stops it. It stops by itself after 2 hours.
- **After an edit**, click **Reload** to see the new text.

The explorer always draws on white and does not use the theme setting. The
diagram's own styling applies. The search also finds hidden helper nodes that
PlantUML adds to some diagrams.

If something goes wrong, the output channel **PlantUML Explorer** has times and
line numbers. It never contains text from your diagrams.

## Settings

| Setting | Default | |
| --- | --- | --- |
| `plantuml.preview.renderTimeoutSeconds` | `60` | Abort a diagram that will not terminate |
| `plantuml.preview.theme` | `default` | `default`, `dark`, `sketchy`, `monochrome` |
| `plantuml.validate.enabled` | `true` | Mark syntax errors in PlantUML files |
| `plantuml.markdownPreview.enabled` | `true` | Draw `plantuml` blocks in the Markdown preview |

There is no engine setting — PlantUML has no analogue to Graphviz's layout
engines.

A changed setting takes effect at once, without reloading the window.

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
