# Contributing

Thanks for helping improve **plantuml-plugins**. This is a pnpm workspace; the
framework-agnostic render logic lives in `@knowvah/plantuml-core` and each
generator gets a thin adapter package.

## The engine is not published

This is the first thing that will bite you.

`@knowvah/plantuml-ts` — and the stdlib packages `@knowvah/plantuml-stdlib`,
`@knowvah/plantuml-stdlib-aws`, `@knowvah/plantuml-stdlib-tupadr3` — are **not on
npm**. Every package here resolves them with pnpm's `link:` protocol, pointing at
a sibling working copy on your disk:

```
~/git/
  plantuml-ts/        ← the engine, cloned and built by you
  plantuml-plugins/   ← this repo
```

`link:` does not fetch, build, or verify anything. If the sibling repo is absent,
`pnpm install` fails with `ERR_PNPM_LINKED_PKG_DIR_NOT_FOUND`. If it is present
but **unbuilt**, install *succeeds* and the failure moves to build time, as
`Cannot find module '@knowvah/plantuml-ts'` — the `exports` map points at
`dist/`, which does not exist on a fresh clone.

Satisfy the prerequisite once:

```bash
cd ..                                                # alongside plantuml-plugins
git clone https://github.com/sseely/plantuml-ts.git
cd plantuml-ts
npm install
npm run build
ls dist/plantuml-ts.js                               # must exist
```

Then, back in this repo:

```bash
pnpm install
pnpm -r build
```

Re-run `npm run build` in the sibling whenever you pull engine changes. `link:`
is a symlink, not a copy — stale `dist/` output is served silently.

## Local development

```bash
pnpm install
pnpm -r build      # build every package (do this first — see below)
pnpm -r test       # test every package
pnpm -r typecheck
```

Build before typecheck/test: the adapter packages resolve
`@knowvah/plantuml-core`'s types through its `exports` → `dist/*.d.ts`, which do
not exist on a clean checkout. Typechecking first fails with
`Cannot find module '@knowvah/plantuml-core'`.

The JetBrains plugin has its own Gradle build and is not part of `pnpm -r`:

```bash
cd packages/jetbrains
./gradlew buildPlugin      # produces build/distributions/*.zip
./gradlew runIde           # sandbox IDE for manual verification
```

It consumes a JS bundle committed under its resources. Regenerate it after
changing `@knowvah/plantuml-core`:

```bash
pnpm --filter plantuml-jetbrains run bundle
```

A Gradle task fails the build on a SHA-256 mismatch, so a stale bundle is loud,
not silent.

## No CI, and no Dependabot version updates

There are no GitHub Actions workflows, by design: CI cannot `pnpm install` a
`link:` dependency on an unpublished sibling repo. The quality gates are local
commands — run them before you push.

The same constraint rules out Dependabot's *update* machinery, which is less
obvious. Dependabot checks out this repo alone, so the `link:` targets resolve
to nothing and the job aborts before it reads a manifest:

```
path_dependencies_not_reachable:
  "@knowvah/plantuml-stdlib at ../../../../plantuml-ts/packages/stdlib"
```

So **do not add `.github/dependabot.yml` here.** One was added and reverted; a
schedule only produces a failing job every week. Nothing about the config is
wrong — the path dependency is unreachable whatever it says, and Dependabot
offers no way to exclude one.

Dependabot *alerts* are unaffected and still worth watching: they come from the
dependency graph, which reads `pnpm-lock.yaml` without installing anything. What
cannot happen automatically is the fix — so alerts here have to be resolved by
hand, with `pnpm update` locally. Note the same applies to org-level Dependabot
security updates: those jobs will fail on this repo too, for the same reason.

Publishing `@knowvah/plantuml-ts` and `@knowvah/plantuml-stdlib` to npm and
replacing the `link:` protocol with version ranges would fix CI, Dependabot and
a fresh clone in one move. `@knowvah/theme` is already published from the
`common` repo, so the machinery exists.

## Conventional Commits are required

Every commit (and every squash-PR title) must follow
[Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<optional scope>): <description>
```

Allowed types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `ci`,
`perf`, `style`.

Rules:

- Subject ≤ 72 characters, lowercase, no trailing period.
- All lines ≤ 80 characters.
- Body (blank line, then wrapped at 80) is required for changes touching more
  than three files, security changes, breaking changes, and non-obvious design
  decisions. The body explains *why* — the diff already shows *what*.
- Breaking changes carry a `BREAKING CHANGE: …` footer.

Scope your changes to the package(s) they affect; a commit that touches two
packages for unrelated reasons should be two commits.

## Branches and PRs

- `feature/<short-description>`, `fix/<…>`, `chore/<…>`, `docs/<…>` — kebab-case.
- Prefer PRs under 400 changed lines, excluding generated files and vendored
  assets.
- Feature and fix branches squash-merge.

## License

By contributing you agree that your contributions are licensed under the
[MIT License](LICENSE).
