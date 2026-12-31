# Changelog

## 0.2.0

- Syntax errors are marked in the editor and in the Problems panel while you
  type. Turn this off with `plantuml.validate.enabled`.
- **PlantUML: Open in Explorer** opens a large diagram with zoom, search,
  details and Focus. It is also a button on the editor and on the preview.
- The preview waits for a pause in typing, and a slow render of old text can no
  longer replace a newer one. A changed setting shows at once.
- Themes work better: `dark` is readable, and `sketchy` and `monochrome` take
  effect. A diagram's own `!theme`, `skinparam` and `<style>` lines now win over
  the `plantuml.preview.theme` setting.

## 0.1.0

First release.

- Syntax highlighting for `.puml`, `.iuml`, `.plantuml` and `.pu` files.
- Live preview beside the editor.
- `plantuml` blocks drawn in the built-in Markdown preview, also when another
  PlantUML extension is installed.
- `!include` of local files and of the C4, ArchiMate, Cloudinsight, Cloudogu and
  Bootstrap libraries, in both previews.
