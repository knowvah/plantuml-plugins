# T4: marks and the setting

**Issue:** #22. **Rollback:** Reversible.

## Task

`diagnostics.ts` keeps a `DiagnosticCollection` for PlantUML documents, and the setting `plantuml.validate.enabled`
(default true) turns it off.

- Check when a document is opened, 200 ms after an edit, and when the setting changes. Reuse T2's delay.
- One error per problem, over the text of its line without the leading blanks, with the source `plantuml`.
- Clear a file's marks when it is closed or stops being PlantUML.
- PlantUML inside Markdown is not checked.

- **Write:** `packages/vscode/src/diagnostics.ts` and test, `extension.ts`, `package.json`, `test/vscode/suite.ts`
- **Read:** `packages/vscode/src/language/validation.ts` and `documents.ts` in `dot-vscode`; the VS Code API page on
  diagnostics

**Observability:** a check that fails, other than by being replaced, is logged with its duration and no text.

## Done when

- Given a file with an error on line 3, when it opens in a real VS Code, then the Problems panel has one error on line 3,
  and fixing the line removes it.
- Given edits during a check, then the marks belong to the newest text.
- Given the setting is turned off, then all marks go away; turned on again, they come back without a reload.
- Given a check that runs out of time, then no marks and no message to the user.
