# T2: the preview waits, and old renders end

**Issue:** #22. **Rollback:** Reversible. **Observability:** N/A.

## Why

`PreviewManager.refresh` runs on every change event. Each starts a worker, and whichever ends last is shown, so a slow
render of old text can replace a newer one.

## Task

- Render 200 ms after the last edit. Opening the preview or changing a setting renders at once.
- A new render for a document ends the one before it.
- `render-service.ts` takes a `kind` and an `AbortSignal`, as in [contracts.md](../contracts.md#worker-requests), so that
  T3 and T5 can add requests. An ended request leaves no thread behind.

- **Write:** `packages/vscode/src/preview-manager.ts`, `render-service.ts`, `render-worker.ts`, `extension.ts`, a new
  module for the delay and the newest-wins rule, and their tests and fixtures
- **Read:** `packages/vscode/src/fixtures/echo-worker.mjs`; how `dot-vscode` does it, in
  `packages/vscode/src/preview-manager.ts` there

## Done when

- Given five edits within 200 ms, then one render, of the last text.
- Given a slow render of old text and a fast one of new text, then the new one is shown and stays.
- Given an ended request, then its worker is terminated and nobody waits for it.
- Given a closed preview, then a pending render does not start.
- The real VS Code tests for the preview still pass.
