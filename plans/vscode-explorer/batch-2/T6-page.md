# T6: the explorer's page and its build

**Issue:** #23. **Rollback:** Reversible. **Observability:** the page reports policy violations and failures after opening.

## Task

Adapt dot: `explorer-page.ts`, `explorer-protocol.ts`, `webview/main.ts` and `webview/page.ts` to the
[page contract](../contracts.md#page), and build them as `dist/explorer.js` with the explorer's worker inside as text.

- **Write:** `packages/vscode/src/explorer-{page,protocol}.ts`, `src/webview/{main,page}.ts` and tests,
  `esbuild.config.mjs`, `scripts/notices.ts`, license texts, `package.json`, `tsconfig*.json`, `.vscodeignore`,
  `pnpm-lock.yaml`
- **Read:** `packages/vscode/esbuild.config.mjs` and `build/` in dot-plugins; the README of `@knowvah/dot-explorer`

## Take care with

- Add `@knowvah/dot-explorer` `^4.10.0`, and `@knowvah/dot-engine` at the version plantuml-engine pins, so that only one
  copy is installed.
- `@loaders.gl` and `@math.gl` ship no license text. dot-plugins keeps copies in `packages/vscode/build/licenses`.
- The page opens the stub `digraph { a }` and answers the explorer's `layout` with `lay-out`.
- Page text comes from messages through `textContent`, never as HTML.

## Done when

- Given `open`, then the page asks for `lay-out 1`; given its bytes, it reports `ready` with the counts.
- Given Cancel, then `cancel-layout 1`, and a late answer is ignored.
- Given `layout-failed`, then the message shows in the panel and is missing from the reported summary.
- The policy is the one in the contract, and the nonce differs for each page.
- The notices name every bundled package. Journal the size of the `.vsix` before and after.
