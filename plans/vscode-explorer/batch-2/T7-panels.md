# T7: panels and the command

**Issue:** #23. **Rollback:** Reversible.

## Task

Adapt dot: `explorer-panel.ts`, `explorer-layout.ts` and `explorer-commands.ts`, without the layout engine choice. The
command is `plantuml.openInExplorer`, "PlantUML: Open in Explorer".

- One panel per diagram and page of a file. Asking again shows the open one.
- The text is the document's current text, with unsaved edits. Relative includes start in its folder.
- After an edit the page shows "File changed" with Reload. A panel finds its diagram by its place in the file; if that
  is gone, it says so.
- The corner of the controls is kept for all files.

- **Write:** `packages/vscode/src/explorer-{panel,layout,commands}.ts` and tests, `extension.ts`, `package.json`
- **Read:** the three files above and their tests

**Observability:** output channel `PlantUML Explorer`: result, counts, duration, line numbers, violations. No text from the
diagram, and no error messages, because they may quote it. The file's name may appear.

## Done when

- Given the command on a PlantUML file, then a panel in the current column, titled `Explore <file>`.
- Given a closed panel, then its export ends.
- Given an edit, then the bar; given Reload, then the new text is exported.
- Given two quick reloads, then only the newest result is shown.
- Given an error, then the log has its line and not its message.
