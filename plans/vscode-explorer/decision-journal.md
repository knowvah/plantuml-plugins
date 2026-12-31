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
