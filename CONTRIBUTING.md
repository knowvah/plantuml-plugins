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

## Releasing the npm packages

Only `@knowvah/plantuml-core` is released to npm so far. You do not set its
version or publish it by hand:

1. Merge Conventional Commits to `main`. Those that touch `packages/core` count
   for its release.
2. [release-please](https://github.com/googleapis/release-please) keeps one
   **release PR** open, with the new version and changelog.
3. A maintainer merges that PR. The **Release** workflow then makes the tag and
   the GitHub release, and publishes to npm with provenance and no stored token.

| Commit | Before 1.0 | From 1.0 |
| --- | --- | --- |
| `fix` | patch | patch |
| `feat` | minor | minor |
| `feat!`, or a `BREAKING CHANGE:` footer | minor | major |
| any other type | no release | no release |

If the release PR's checks wait for approval, approve the run in the Actions tab.
If a publish fails, run the workflow again on `main`: it publishes each version
that npm does not have.

### First-time npm setup

A maintainer does this once. npm takes a trusted publisher only for a package
that exists, so the first version is published by hand. Until then the workflow
skips the package with a warning.

**1. Create the environment**, limited to `main`:

```bash
gh api -X PUT repos/knowvah/plantuml-plugins/environments/release \
  -F 'deployment_branch_policy[protected_branches]=false' \
  -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST \
  repos/knowvah/plantuml-plugins/environments/release/deployment-branch-policies \
  -f name=main
```

Actions must also be allowed to create pull requests, in the repo's settings
under Actions → General. It is on now.

**2. Publish the first version** from an up-to-date `main`. Use `pnpm pack`, not
`npm pack`, which would leave `workspace:` versions in the package:

```bash
pnpm install --frozen-lockfile
pnpm -r build
npm login
npm publish "$(cd packages/core && pnpm pack --pack-destination "$(mktemp -d)" | tail -1)" \
  --access public
```

**3. Mark that commit as released**, so that the next changelog starts after it:

```bash
gh release create plantuml-core-v0.1.0 --repo knowvah/plantuml-plugins \
  --target "$(git rev-parse HEAD)" --title 'plantuml-core: v0.1.0' \
  --notes 'First release on npm.'
```

**4. Add the trusted publisher** on npmjs.com, in the package's settings under
Trusted Publisher → GitHub Actions:

| Field | Value |
| --- | --- |
| Organization or user | `knowvah` |
| Repository | `plantuml-plugins` |
| Workflow filename | `release.yml` |
| Environment name | `release` |
| Allowed actions | `npm publish` |

To release another package, add its folder to `release-please-config.json` and
its version to `.release-please-manifest.json`. Give its `package.json` the
`homepage`, `repository` and `publishConfig` that `packages/core` has, then do
steps 2 to 4 for it.

## Releasing the VS Code extension

`plantuml-vscode` goes to the VS Code Marketplace and Open VSX, both from one
`.vsix`:

1. In a pull request, raise `version` in `packages/vscode/package.json` and
   describe the changes in `packages/vscode/CHANGELOG.md`.
2. Test the packaged extension in a real VS Code. This downloads VS Code the
   first time; CI runs it too.

   ```bash
   pnpm -r build
   pnpm --filter plantuml-vscode test:vscode          # oldest supported, then latest
   ```

3. After merging, run the **Publish VS Code Extension** workflow on `main`. It
   skips a registry that already has this version, so it is safe to run again.

The workflow signs in to the Marketplace through the `vscode-marketplace`
environment, with no stored token. Open VSX does too after the first release. See
[First-time publishing setup](#first-time-publishing-setup).

To support only newer VS Code versions, raise `engines.vscode` and
`@types/vscode` together. Keep them low: editors that install from Open VSX are
often based on an older VS Code.

### First-time publishing setup

A maintainer does this once. It reuses the Azure managed identity that publishes
`dot-vscode`, named `dot-plugins`, which is already a member of the `knowvah`
Marketplace publisher. You need the `az` and `gh` CLIs, rights to edit that
identity, and admin on this repo.

**1. Create the environment**, limited to `main`:

```bash
gh api -X PUT repos/knowvah/plantuml-plugins/environments/vscode-marketplace \
  -F 'deployment_branch_policy[protected_branches]=false' \
  -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST \
  repos/knowvah/plantuml-plugins/environments/vscode-marketplace/deployment-branch-policies \
  -f name=main
```

**2. Let the workflow sign in to Azure.** Sign in to the tenant that holds the
identity, and add a credential for this repo to it:

```bash
az login --tenant <tenant-id>
az identity federated-credential create \
  --identity-name dot-plugins --resource-group vs-code-extensions \
  --name github-vscode-auth-plantuml-plugins \
  --issuer https://token.actions.githubusercontent.com \
  --subject 'repo:knowvah@285210225/plantuml-plugins@1327884084:environment:vscode-marketplace' \
  --audiences api://AzureADTokenExchange
```

It is a managed identity, not an app registration, so `az ad app list` does not
show it.

The numbers in the subject are GitHub's IDs for the owner and the repo. It must
match exactly. To check the part before `:environment:`, run
`gh api repos/knowvah/plantuml-plugins/actions/oidc/customization/sub`.

**3. Get an Open VSX token for the first release.** Open VSX can trust the
workflow without a token, but only for an extension that already exists. Sign in
to [open-vsx.org](https://open-vsx.org) with an account that owns the `knowvah`
namespace, and create a token under Settings → Access Tokens. It is shown only
once. Step 6 removes it.

**4. Add the secrets.** Each command asks for the value:

```bash
gh secret set AZURE_CLIENT_ID --repo knowvah/plantuml-plugins --env vscode-marketplace
gh secret set AZURE_TENANT_ID --repo knowvah/plantuml-plugins --env vscode-marketplace
gh secret set OVSX_PAT --repo knowvah/plantuml-plugins --env vscode-marketplace
```

Look up the first two values with:

```bash
az identity show --name dot-plugins --resource-group vs-code-extensions \
  --query '{AZURE_CLIENT_ID:clientId, AZURE_TENANT_ID:tenantId}'
```

**5. Make the repo public**, or the listing's homepage, issues and license links
are dead for users. This exposes the whole Git history, pull requests and
issues, so check them for secrets first:

```bash
gh repo edit knowvah/plantuml-plugins --visibility public \
  --accept-visibility-change-consequences
```

**6. After the first release, replace the Open VSX token** with a trusted
publisher. On open-vsx.org, under Settings → Trusted Publishers, pick the
`knowvah` namespace and the `plantuml-vscode` extension, then GitHub Actions:

| Field | Value |
| --- | --- |
| Organization or User name | `knowvah` |
| Repository name | `plantuml-plugins` |
| Workflow filename | `publish-vscode.yml` |
| Environment name | `vscode-marketplace` |

Delete the token on open-vsx.org, and its secret here. The workflow uses the
token for as long as the secret exists:

```bash
gh secret delete OVSX_PAT --repo knowvah/plantuml-plugins --env vscode-marketplace
```

Do this once the repo is public. For a private one, Open VSX asks for a one-time
code on the next publish; see its
[trusted publishing guide](https://github.com/eclipse/openvsx/wiki/Trusted-Publishing).

## Conventional Commits are required

Every commit must follow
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
- Pull requests merge with a merge commit; squash and rebase merging are off.
  Every commit reaches `main`, so tidy up fixup commits first.
- Commits must be signed (`git commit -S`), or GitHub blocks the merge.

## License

By contributing you agree that your contributions are licensed under the
[MIT License](LICENSE).
