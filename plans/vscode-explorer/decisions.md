# Decisions

Approved by Scott on 2026-12-30.

| ID | Decision |
|---|---|
| D1 | The grammar checks first; the engine confirms before anything is marked |
| D2 | The explorer is `@knowvah/dot-explorer`, unchanged; it gets xdot from the engine |
| D3 | The page opens a stub without positions, and the export runs as the explorer's "layout" |
| D4 | The export function is in `plantuml-core/browser`, one diagram per call |
| D5 | Only diagram types with xdot open in the explorer; others get a message |
| D6 | No jump from the diagram to the source |
| D7 | `plans/` is tracked in git |
| D8 | The minimum VS Code version stays 1.125 |

## D1: grammar first, engine confirms

- **Why the grammar:** `@knowvah/plantuml-grammar` needs no layout. 1,000 lines take about 6 ms, where a render takes 400
  to 800 ms.
- **Why confirm:** it does not expand the preprocessor. On 4,392 files of plantuml-engine's corpus it rejected 148 that the
  engine draws: 129 of about 800 with preprocessor lines, and 19 of about 3,500 without.
- **When the engine is asked:** the grammar rejects the diagram, its `@end...` is missing, or it has an `!include`. The
  last two are cases the grammar accepts although the engine may not.
- **What is not marked:** an engine error of the kind `internal`, which is the engine's fault. Also errors that only the
  engine finds: 27 of the plain files, mostly for meaning, such as a name used twice, and 24 of those with preprocessor
  lines, unless they have an `!include`. They are not marked; the preview shows them. Errors in the body of `@startjson` and `@startyaml` are found by neither.
- Improvements are filed as plantuml-grammar #20, #21 and #22. Do not wait for them.
- **Rejected:** a parser of our own; the engine alone, which lays out every valid diagram to check it.

## D2 and D3: the explorer

- The engine's xdot opens in dot-explorer 4.10.0 and looks like the SVG. Tried on 2026-12-30 with the published packages.
- `explorer.open(stub, { layout })` calls `layout(signal)` when a node has no position. A stub `digraph { a }` therefore
  gives the elapsed time, a Cancel button and an error text for free. Tried: success, failure and Cancel all behave, and
  Cancel aborts the signal.
- **Consequence:** the page says "Laying out…", which is true for PlantUML too. No waiting screen is written here.

## D4: where the export lives

`renderDiagramXdot` stands beside `renderDiagram` in `packages/core/src/browser.ts`. It is synchronous and takes an
include store, so VS Code uses it with its own `Includes`, and the JetBrains page (#25) can use it later.

## D5: types

The engine gives graphs for sequence, class, object, component, deployment, use case, state and both kinds of activity
diagram. **Trap:** a component diagram with `!pragma layout elk` also comes back as `unsupported`, with `diagramType`
`description`. The message must not say that component diagrams are unsupported.

## D6: no jump to the source

A `line` on an element from an included file is a line of that file (plantuml-engine #462), and the explorer does not
report its selection (dot-plugins #97).

## D8: VS Code version

`dot-vscode` asks for 1.150 because 1.125 was old, not because the explorer needs it (its commit `3fc4c3c`). The tests on
the oldest version decide. If they fail for that reason, stop.

## Operational answers

- **How we know it works:** unit tests, and checks in a real VS Code on the oldest and latest version.
- **Logs:** an output channel, `PlantUML Explorer`, with counts, times, line numbers and content policy violations. Never
  text from a diagram, an element's name or an include's path.
- **Rollback:** Reversible. Revert the PRs. The only thing stored is the corner of the explorer's controls.
- **Load:** the export runs in a worker thread that can be ended. A chain took 0.7 s for 1,000 components, 1.4 s for 3,000
  and 6.4 s for 10,000, with the default stack for the first two. 1,000 components with links that point back up took
  almost 5 minutes, so the limit is 2 hours, as in `dot-vscode`, and Cancel always works.
- **Likely problems:** a slow layout (Cancel); a type without xdot (message); a wrong mark (D1, and the setting); an old
  result over a new one (T2 fixes it for the preview, and every later result carries its request).
- **Compatibility:** no setting is removed. One is added, `plantuml.validate.enabled`.

## Known limits, for the README

- Hidden helper nodes appear in search until dot-plugins #146 is released.
- A mark covers the whole line, and its text is the engine's: usually only "Syntax Error?".
- The explorer draws on white and ignores the theme setting. The diagram's own styling applies.
