# T1: xdot from core

**Issue:** #22. **Rollback:** Reversible. **Observability:** N/A, no new operation in an editor.

## Task

Add `renderDiagramXdot` to `packages/core/src/browser.ts` as in [contracts.md](../contracts.md#export), on top of the
engine's `renderXdotPagesSync`.

- **Write:** `packages/core/src/browser.ts`, `browser.test.ts`, `packages/core/README.md`; the JetBrains bundle and its
  `.sha256`
- **Read:** `packages/core/src/browser.ts` (`renderDiagram`), `shared.ts` (`ensureStartDirective`); the engine's
  `XdotResult` type; [decisions.md](../decisions.md#d5-types)

## Take care with

- Bare source gets a `@startuml` line, so the engine's line is one too high. Correct it. Bare source passed on without
  it is an error.
- Keep the include rules and messages of `renderDiagram`.
- Pass on the engine's `reason`: T3 must not mark `internal`. An include that the store lacks is `include`.

## Done when

- Given a component diagram, then one `graph` whose xdot holds both nodes.
- Given bare `A -> B` and then a bad line 2, then an `error` with line 2; the same text in `@startuml` gives line 3.
- Given two pages with `newpage`, then two graphs.
- Given a Gantt diagram, then `unsupported` with `gantt`; with a bad line in it, then an `error` with that line.
- Given an `!include` that the store lacks, then an `error` with the same message as `renderDiagram`.
- Given anything, it does not throw.
