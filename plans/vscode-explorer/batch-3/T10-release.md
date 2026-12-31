# T10: README, change log, 0.2.0

**Issue:** #24. **Rollback:** Reversible until published. **Observability:** N/A.

## Task

- `packages/vscode/README.md`: error marks, the explorer with its supported types, the new setting, and the
  [known limits](../decisions.md#known-limits-for-the-readme)
- `packages/vscode/CHANGELOG.md` and version 0.2.0. Name the theme changes that came with the engine upgrade: `dark` is
  readable now, `sketchy` and `monochrome` take effect, and a diagram's own styling wins over the setting.
- `packages/vscode/package.json`: the description and keywords, if they no longer fit
- `STATUS.md`: what is done, and what is next (#25, #26)
- The root `README.md`, if it lists the extension's features

- **Write:** the files above
- **Read:** `CONTRIBUTING.md`, "Releasing the VS Code extension"

## Done when

- Every feature the README names was seen working in T4 or T9.
- `pnpm diagrams` changes nothing.
- The packaged extension passes the real VS Code tests.
- The PR tells Scott to run the **Publish VS Code Extension** workflow after merging.
