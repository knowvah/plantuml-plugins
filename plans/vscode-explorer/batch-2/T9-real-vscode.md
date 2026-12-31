# T9: checks in a real VS Code

**Issue:** #23. **Rollback:** Reversible. **Observability:** N/A.

## Task

Extend `packages/vscode/test/vscode/suite.ts` for the explorer. The extension's API gives tests an event with the page's
messages, as in `dot-vscode`.

- **Write:** `packages/vscode/test/vscode/{suite,devtools}.ts`, `src/extension.ts` for the test event only
- **Read:** `packages/vscode/test/vscode/` in dot-plugins

## Done when

On the oldest and the latest VS Code:

- A component diagram with a package, a note and a C4 include opens as `ready` with the right counts.
- Search for a component's name finds it.
- A sequence diagram, a class diagram and a state diagram open as `ready`.
- A diagram with a sprite opens, and its image causes no violation.
- A mind map shows the message with the supported types.
- Cancel ends a slow export, and Reload works after it.
- No test sees a `violation` or `failed` message.

If the CI runner cannot draw with WebGL, keep the checks that need it for local runs, and say so in the PR.
