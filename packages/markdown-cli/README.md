# @knowvah/plantuml-markdown-cli

Show PlantUML diagrams on GitHub. `plantuml-md` renders the fences in your
Markdown files to SVG files and links them above the source, in place. No Java,
no server.

```bash
plantuml-md README.md "docs/**/*.md"
```

A `plantuml` fence in `README.md` becomes:

````markdown
<!-- plantuml:begin -->
![PlantUML diagram](images/README.1.svg)

<details>
<summary>Diagram source</summary>

```plantuml
@startuml
Alice --> Bob: hello
@enduml
```

</details>

<!-- plantuml:end -->
````

To change a diagram, edit its fence and run the command again. Everything else
between the markers is regenerated, so keep your own text outside them. Commit
the images with the Markdown.

## Why files

GitHub strips inline `<svg>` and blanks `data:` image URLs, so an image has to
be a file. The source is in `<details>` rather than an HTML comment because
`-->`, a common PlantUML arrow, ends a comment.

## Images

Images go in an `images/` folder beside each Markdown file, named
`<markdown-file>.<n>.svg`: `docs/guide.md` gets `docs/images/guide.1.svg`,
`docs/images/guide.2.svg`, and so on. A fence holding several `@startuml` blocks
gets one image per block.

Adding or removing a diagram renumbers the ones after it, and images no longer
used are deleted. The command only overwrites or deletes images it generated;
it stops with an error if another file has the name it needs.

A diagram's one-line `title` becomes the image's alt text.

## Options

| Option | Effect |
| --- | --- |
| `--check` | Write nothing; exit 1 if any output is missing or out of date |
| `--staged` | Convert the `.md` files staged in git and stage the results; see below |

An engine upgrade can change the SVGs, so regenerate them when `--check` fails
after one.

`puml` and `uml` fences work too. Per fence, `theme=<name>` is passed to the
engine, and `no-render` leaves the fence alone. Relative `!include` paths resolve against the Markdown file.

Exit codes: `0` success, `1` a broken diagram or stale output, `2` bad usage.
Errors give the file and line, and a file with an error is left untouched.

## Whole repository

```bash
git ls-files -z '*.md' | xargs -0 plantuml-md
```

Going through git skips ignored files, which a `"**/*.md"` pattern would not.

## Pre-commit hook

Git has no hook for saving a file; the closest is `pre-commit`. Make this an
executable `.githooks/pre-commit`:

```sh
#!/bin/sh
exec plantuml-md --staged
```

Then turn it on, once per clone:

```bash
git config core.hooksPath .githooks
```

Staged `.md` files are converted, and the results join the commit. The commit is
blocked, with nothing changed, when:

- a diagram is broken;
- a file with diagrams has unstaged changes, since adding it would commit those
  too;
- `git commit <file>` names files and diagrams would have to be added. Stage the
  files and run `git commit` instead.

## Limits

- Only `.md` files.
- Deleting or renaming a Markdown file leaves its old images behind.
- A fence must start on its own line, not beside a list marker (`- `).
