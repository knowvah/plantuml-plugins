# Decision journal

| When | Task | What | Why |
|---|---|---|---|
| 2026-12-30 | Before T1 | Stopped at step 1 of "Before the first task". Nothing was started. | `origin/main` (a3463f5) asks for `@knowvah/plantuml-engine` `^0.7.0`. The upgrade to `^0.14.0` is staged on `chore/engine-0.14`, but not committed, pushed or merged. |
| 2026-12-30 | Before T1 | No comment on #22 to #24 | No deliverable was started, and the wait is only for a merge. |
| 2026-12-30 | Before T1 | Resumed: PR #27 is merged, work branch created from 934b44d | The engine precondition now holds. |
| 2026-12-30 | Batch 1 | Baseline gates pass on 5ffc454. Start comment posted on #22 | |
| 2026-12-30 | T1 | The `line` attributes inside the xdot of bare source stay one too high | Nothing reads them yet (D6), and files almost always have a start line. Error lines are corrected. |
| 2026-12-30 | T2 | Unit tests use a small in-memory `vscode` (`test/helpers/fake-vscode.ts`), as `dot-vscode` does | The newest-wins rule needs renders that end in a chosen order. |
| 2026-12-30 | T3 | **For review.** A file without any `@start…` line is not checked | It may be a library for `!include`, which is valid only in the file that includes it. The preview still shows its errors. |
| 2026-12-30 | T3 | **For review.** `examples/aws-offline.puml` gets a mark, although T3 expects none for the examples | It is the JetBrains example. This extension does not have `awslib14`, so its preview shows the same error today. The test asserts that an example is marked only if the preview cannot draw it. |
| 2026-12-30 | T3 | The message of `Includes.problem()` is used for every error, not only for the reason `include` | The engine gives the reason `source` for a library include that is not found, with a Java exception as its text. |
| 2026-12-30 | T3 | The grammar's model is a file beside the bundle, and checks have a service of their own (`check-service.ts`) | Every preview thread would otherwise load 3.8 MB. First check 0.23 s, 1,000 lines 32 ms after that. |
| 2026-12-30 | T3 | Checked the 4,401 files of plantuml-engine's `tests/corpus` with the built worker: 107 marked, and the preview draws none of those. 5 s for all | Two files with a repeated `@startuml` were marked at first. Fixed: a start line with nothing under it, before another start line, is skipped. A diagram that loses its content that way is still marked. |
| 2026-12-30 | T4 | Failed checks are logged to `PlantUML Explorer`, the only channel in the decisions, without the reason | The reason could quote the file. |
| 2026-12-30 | T4 | Only documents on disk and unsaved ones are checked | The old side of a diff would otherwise add errors to the Problems panel. |
| 2026-12-30 | T4 | `includeFolder` moved to a file of its own | The preview and the marks both need it. |
| 2026-12-30 | Batch 1 | All gates pass: build, typecheck, 462 unit tests, 9 tests each in VS Code 1.125.0 and 1.151.1, `gradlew test buildPlugin`. The package is 3.85 MB. | One run failed before that because the bundle was not rebuilt; no code was at fault. |
| 2026-12-30 | Batch 1 | Finished comment posted on #22; signing script for PR 1 written. Batch 2 started, start comment posted on #23 | |
| 2026-12-30 | T5 | Pages count from 0. An error is shown with its line in the file; what may be logged is a separate field | The log must not hold messages. A chain of 3,000 components took 2.4 s with the default stack, thread start included. |
| 2026-12-30 | T6 | The page's tests use plain fakes instead of `jsdom` | `jsdom` is not among the dependencies that stop condition 7 allows. The page gets its elements passed in, so nothing is lost. |
| 2026-12-30 | T6 | `.vsix`: 3.85 MB before, 4.3 MB after. The page is 1.5 MB | Far below the limit of 5 MB of growth. |
| 2026-12-30 | T7 | A failure that the page reports is logged as "the page failed", without its text | The brief allows no error messages in the log. `dot-vscode` does log this one. |
| 2026-12-30 | T8 | A repeated start line is now skipped in `splitDiagrams` itself, not only by the check | The list of diagrams would otherwise offer an empty one. The preview's fallback gets the same fix. |
| 2026-12-30 | T8 | The offer comes only for timeouts, not for large files as in `dot-vscode` | The brief names only timeouts. |
| 2026-12-30 | T9 | The slow diagram of the tests is a chain of 1,000 components with 300 links across it | It takes over 25 s. The first choice took under 2 s, so two tests were races. |
| 2026-12-30 | T9 | The test helper gives a webview page one second to answer | A page that was closing held up a test for up to 16 s. The extension was not slow: cancel, reload and draw take 0.4 s. All gates now take 33 s instead of 113 s. |
| 2026-12-30 | T9 | Two VS Code windows side by side make the tests unreliable; the versions run in turn, as before | Waits failed that pass when each version runs alone. |
| 2026-12-30 | Batch 2 | All gates pass: build, typecheck, 537 unit tests, 21 tests each in VS Code 1.125.0 and 1.151.1. The package is 4.3 MB. `packages/core` did not change | |
| 2026-12-30 | Batch 2 | Finished comment posted on #23, start comment on #24. Batch 3 started | |
| 2026-12-30 | T9 | `src/explorer-export.test.ts` changed too, which is in T5's write-set and not in T9's | Its Cancel test used the same diagram that turned out to be too fast. Only the test changed. |
| 2026-12-30 | Batch 2 | Corpus check repeated, because T5 and T8 changed how files are split: 4,401 checked, 107 marked, none of those is drawn by the preview | |
| 2026-12-30 | T10 | One more test in a real VS Code: zoom, Focus and the details of a component | The README names them, and T10 asks that every feature it names was seen working. |
| 2026-12-30 | T10 | `STATUS.md`: old test counts and the note about a sibling engine are corrected as well | They were wrong, and the file says what is verified. |
| 2026-12-30 | Batch 3 | All gates pass: build, typecheck, 537 unit tests, 22 tests in each VS Code. `pnpm diagrams` changes nothing | Only texts changed after that run. |
| 2026-12-31 | After T10 | Scott announced `@knowvah/plantuml-grammar` 1.1.0; upgraded from 1.0.3, in PR 3. No code changes: its new status `uncertain` still counts as not accepted, so the engine confirms it (D1) | Of 4,401 corpus files, 217 now need the engine for a rejection instead of 251. The same 107 files are marked. All gates pass: 537 unit tests, 22 tests in each VS Code. |
| 2026-12-31 | After T10 | The explorer's tests failed in CI (PRs #29 and #30). Cause: `test/vscode/run.mts` started VS Code without `--enable-unsafe-swiftshader`, and Chromium refuses software WebGL without it on a machine with no GPU ("WebGL2 blocklisted"). `dot-plugins` passes it on Linux; it was missed when the launcher was adapted | Reproduced in a Linux container: the same 11 tests fail without the flag, and all 22 pass with it in VS Code 1.125.0 and 1.151.1. Ruled out: the content policy (no violation reported) and the export (tests without WebGL pass). |
