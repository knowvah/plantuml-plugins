# Mission: vscode-explorer, error marks and an explorer for PlantUML in VS Code

**Before anything else, read `~/.claude/docs/reference/autonomous-execution.md` in full.** Read it, this file and
`decision-journal.md` again after every compaction.

## Objective

`plantuml-vscode` 0.2.0 marks syntax errors in the editor while the author types, and opens large diagrams in
`@knowvah/dot-explorer` with pan, zoom, search, details and Focus. The explorer glue follows `dot-vscode`; the
diagram comes from plantuml-engine as xdot. A valid diagram is never marked.

**Out of scope:** the JetBrains plugin (#25); completion, outline, navigation, hover, colors (#26); jumping from the
diagram to the source; new highlighting; changes to other repositories; publishing, tagging and merging.

## Status

| Batch | Tasks | Issue | PR branch | Done |
|---|---|---|---|---|
| [1 Errors](batch-1/overview.md) | T1-T4 | #22 | `feature/vscode-errors` | [x] |
| [2 Explorer](batch-2/overview.md) | T5-T9 | #23 | `feature/vscode-explorer` | [x] |
| [3 Release](batch-3/overview.md) | T10 | #24 | `feature/vscode-0.2.0` | [x] |

All tasks run inline and in order. They share `extension.ts`, `package.json` and the build script, so nothing runs in
parallel.

## Documents

| File | What |
|---|---|
| [decisions.md](decisions.md) | Decisions, operational answers, measured facts |
| [contracts.md](contracts.md) | Types and messages that more than one task uses |
| [diagrams/component-map.md](diagrams/component-map.md), [diagrams/data-flow.md](diagrams/data-flow.md) | Structure, and the two main flows |
| [decision-journal.md](decision-journal.md) | Append to it |

## GitHub issues

Repository `knowvah/plantuml-plugins`. Progress comments: executor.

| Issue | Type | Title | Parent | Blocked by | Tasks |
|---|---|---|---|---|---|
| #21 | Epic | Bring the DOT editor features to the PlantUML plugins | | | |
| #22 | User Story | Story: see syntax errors in the editor | #21 | | T1-T4 |
| #23 | User Story | Story: explore a large PlantUML diagram in VS Code | #21 | #22 | T5-T9 |
| #24 | Task | Release plantuml-vscode 0.2.0 | #21 | #23 | T10 |

#24 also asks for the published release, which Scott does. Its PR says `Refs: #24`, not `Closes`.

## Before the first task

1. The engine upgrade (`chore/engine-0.14`) must be merged. Check that `packages/core/package.json` on `origin/main`
   asks for `@knowvah/plantuml-engine` `^0.14.0`. If not, stop.
2. Create `work/vscode-explorer` from `origin/main`.
3. First commit, `docs(plan): add the vscode-explorer brief`: remove the line `plans/` from `.gitignore` and add this
   folder. Do not add `plans/plantuml-plugins-bootstrap`; put `plans/plantuml-plugins-bootstrap/` in `.gitignore`.
4. Run the quality gates once. If one fails, stop: the baseline passed on 2026-12-30.

## Commits, branches and pull requests

- **Work branch:** `work/vscode-explorer`, local only. Never push it. One unsigned commit per task, for example
  `feat(vscode): mark syntax errors`, with `Refs: #22` and the `Co-Authored-By:` trailer of the model that wrote it.
- **GitHub accepts only signed commits, and Scott's key needs a PIN.** Do not sign, and do not try to push unsigned
  commits. When a batch passes its gates, write one script in the session's scratchpad folder that Scott runs in his
  own terminal. For its PR it:
  1. takes the tree of the batch's last task commit, and makes one signed commit from it with
     `git commit-tree -S -p <parent>`; the parent is `origin/main`, or the PR commit before it
  2. checks that the tree is the same, the parent is right and the commit is signed, and stops before pushing if not
  3. pushes the PR branch and opens the PR with `gh pr create --base main`
- Merge `origin/main` into the work branch first if it has moved, and rerun the gates.
- Each PR body says what users get, says which PR it builds on, closes its story (`Closes #22`), and says why it is over
  400 lines if it is. It ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- **Not allowed:** merge, force-push, tag, publish, run a publish workflow, change secrets, environments or signing
  settings.
- The repository is public: no email addresses, secrets or home-folder paths in commits, issues, PRs or this folder.

## Environment

- `~/git/knowvah/dot-plugins` is a read-only reference. Read its files with `git show origin/main:<path>`, because its
  working tree is on another branch. Both repositories are MIT and Scott's, so code may be copied and adapted.
- `test:vscode` opens VS Code windows on Scott's screen and takes about a minute. Close only what you started.
- `packages/vscode/dist` and `THIRD_PARTY_NOTICES.txt` are build output.

## Quality gates (after every batch)

Build first. The others can then run at the same time.

| Command | Pass |
|---|---|
| `pnpm -r build` | exit 0 |
| `pnpm -r typecheck` | exit 0 |
| `pnpm -r --no-bail test` | exit 0 |
| `pnpm --filter plantuml-vscode test:vscode` | exit 0, oldest and stable VS Code |
| `git diff --name-only <last commit of the batch before>...HEAD` | only the batch's write-sets and this folder |

There is no linter. The complexity hook applies: 500-line files, 30-line functions, CCN 10, 5 parameters. Write the
test first for anything with logic. Keep `vscode` imports out of modules that hold logic, as the package does today.

If `packages/core` changes, the JetBrains bundle is stale: rebuild it with
`pnpm --filter plantuml-jetbrains run bundle`, commit it with the task, and run
`cd packages/jetbrains && ./gradlew test buildPlugin`.

## Stop and ask Scott

1. Another repository would have to change. Propose the issue; do not work around it silently.
2. A diagram that renders gets a mark, and the cause is not in this repository.
3. The explorer page's content policy would have to be looser than in [contracts.md](contracts.md#page).
4. The minimum VS Code version (1.125) would have to go up.
5. The same check fails after two fixes. State the cause, or what is ruled out.
6. A file outside the task's write-set must change, or a decision or contract turns out to be wrong.
7. A dependency is needed beyond `@knowvah/dot-explorer`, `@knowvah/dot-engine` and `@knowvah/plantuml-grammar`, or the
   notices build finds a license that is not in its list.
8. The packaged extension grows by more than 5 MB.

## Push forward, and log it

- Names of files, functions and tests inside the write-sets; splitting for the complexity limits
- Wording of messages, settings and the README
- Extra test cases
- How a file from dot-plugins is adapted

## Summary, 2026-12-30

- **Tasks:** 10 of 10 done, plus one fix commit in batch 1.
- **Decisions:** all in the [journal](decision-journal.md). Two are flagged for review: a file without any `@start...`
  line is not checked, and `examples/aws-offline.puml` gets a mark.
- **Gates:** all pass. 537 unit tests, and 22 tests each in VS Code 1.125.0 and 1.151.1. Of 4,401 corpus files, 107 are
  marked, and the preview draws none of those. The packaged extension grew from 3.85 MB to 4.3 MB in batch 2.
- **Not checked:** whether the CI runner can draw with WebGL. The first run of PR 2 shows it.
- **Left for Scott:** sign and open the three PRs, merge them in order, and run the **Publish VS Code Extension** workflow.
