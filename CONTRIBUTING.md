# Contributing

Thanks for helping improve **plantuml-plugins**. This is a pnpm workspace; the
framework-agnostic render logic lives in `@knowvah/plantuml-core` and each
generator gets a thin adapter package.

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

## Diagrams in this repo's Markdown

GitHub does not render PlantUML, so each `plantuml` fence here is shown as an
SVG in an `images/` folder beside its Markdown file. Edit the fence, then run:

```bash
pnpm diagrams
```

Or have a pre-commit hook do it for the files you commit. Turn it on once per
clone; like everything else here, it needs `pnpm -r build` first:

```bash
git config core.hooksPath .githooks
```

See [the CLI's README](packages/markdown-cli/README.md) for when it blocks a
commit.

## CI and Dependabot

`.github/workflows/ci.yml` runs the same commands as above, plus
`pnpm audit --prod --audit-level high`, on every pull request. It does not run
the JetBrains Gradle build; run that locally when you touch the plugin.

The engine and its stdlib packages come from npm, so Dependabot version updates
work here (`.github/dependabot.yml`). An earlier `dependabot.yml` was reverted
because the engine was then a `link:` to an unpublished sibling checkout, which
Dependabot cannot reach. Do not reintroduce a `link:` or `file:` dependency on
a path outside this repo: it breaks CI, Dependabot and fresh clones at once.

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
