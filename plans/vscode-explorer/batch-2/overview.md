# Batch 2: explorer

Story #23. **PlantUML: Open in Explorer** in VS Code.

| ID | Description | Agent | Writes | Depends on | Done |
|---|---|---|---|---|---|
| [T5](T5-export.md) | Export in the background, with Cancel | inline | `packages/vscode/src` | T1, T2, T3 | [ ] |
| [T6](T6-page.md) | The explorer's page and its build | inline | `packages/vscode` | T5 | [ ] |
| [T7](T7-panels.md) | Panels and the command | inline | `packages/vscode` | T6 | [ ] |
| [T8](T8-choose-and-offer.md) | Several diagrams, buttons, the offer | inline | `packages/vscode` | T7 | [ ] |
| [T9](T9-real-vscode.md) | Checks in a real VS Code | inline | `packages/vscode/test` | T8 | [ ] |

In the task files, "dot:" is `packages/vscode/src/` in dot-plugins at `origin/main` (`14b8321` when this was written).
