# Batch 1: errors

Story #22. Syntax errors are marked in the editor, and the preview settles down while the author types.

| ID | Description | Agent | Writes | Depends on | Done |
|---|---|---|---|---|---|
| [T1](T1-core-xdot.md) | xdot from `plantuml-core/browser` | inline | `packages/core`, JetBrains bundle | | [x] |
| [T2](T2-preview-timing.md) | The preview waits, and old renders end | inline | `packages/vscode/src` | | [x] |
| [T3](T3-check.md) | The check | inline | `packages/vscode` | T1, T2 | [x] |
| [T4](T4-marks.md) | Marks and the setting | inline | `packages/vscode` | T3 | [x] |
