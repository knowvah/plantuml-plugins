# T3: the check

**Issue:** #22. **Rollback:** Reversible. **Observability:** N/A; T4 logs failures.

## Task

Find the problems in a file, as [D1](../decisions.md#d1-grammar-first-engine-confirms) says.

1. Move `splitDiagrams` from `render-source.ts` to `diagrams.ts`, with line numbers ([contract](../contracts.md#diagrams)).
2. `check.ts`: for each diagram, ask the grammar with `raw: true`. If it rejects, or the `@end...` is missing, or there is
   an `!include`, ask `renderDiagramXdot`. Only an `error` with the reason `source` or
   `include` is a problem.
3. Add the `check` request to the worker.

- **Write:** `packages/vscode/src/{diagrams,check,render-source,render-service,render-worker}.ts` and tests,
  `packages/vscode/package.json`, `esbuild.config.mjs`, `scripts/notices.ts` if needed, `pnpm-lock.yaml`
- **Read:** README of `@knowvah/plantuml-grammar` 1.0.3 (`loadEngine`, `accepts`, `timeoutMs`);
  `packages/vscode/src/includes.ts`

## Take care with

- The grammar model is 3.8 MB of JSON. Load it only for a check, and only once per thread. Keep it out of
  `extension.js`, which VS Code loads at startup.
- **One thread that stays alive for checks** is better than one per check: the first verdict costs up to 240 ms for
  compiling. End it when a check is replaced or takes longer than 10 s, and start a new one for the next.
- An `internal` error is a fault of the engine on a diagram that may be valid. Do not mark it.
- If the grammar throws or runs out of time, ask the engine. If the engine runs out of time, report no problem.
- The line of a problem is the diagram's `firstLine` plus the line inside it. An error without a line goes on the
  `@start...` line.
- For an include that is not found, use the message of `Includes.problem()`.

## Done when

- Given a bad line in the second diagram of a file, then one problem on that line of the file. The same with CRLF.
- Given an error inside an included file, then the problem is on the `!include` line.
- Given valid files with a procedure call, a macro, `!else`, a C4 include, a line that ends in `\`, and `@pause`, then no
  problems.
- Given `@startuml` without `@enduml`, then a problem on the `@startuml` line.
- Given a valid Gantt, JSON or `!pragma layout elk` diagram, then no problems.
- Given an `internal` error from the engine, then no problems.
- Given a valid diagram without preprocessor lines, then the engine is not called.
- Given every `.puml` file in `examples/` and every valid source in this package's tests, then no problems.
