# T8: several diagrams, buttons, the offer

**Issue:** #23. **Rollback:** Reversible. **Observability:** N/A beyond T7.

## Task

- **Several diagrams or pages:** a quick pick. Each item has the `title` or the name after `@startuml` if there is one, or
  else its type and number, and its line. The diagram under the cursor is first. With one diagram there is no question.
- **Buttons:** in the title bar of the editor and of the preview.
- **Offer:** when the preview runs out of time, a notification offers the explorer, once per file and session.

- **Write:** `packages/vscode/src/explorer-commands.ts`, `explorer-offer.ts`, a module that lists diagrams,
  `preview-manager.ts`, `render-service.ts`, tests, `package.json`
- **Read:** dot: `explorer-offer.ts`

## Take care with

- Pages come from `newpage`, which only sequence diagrams have. Count its lines; do not lay the diagram out to find them.
- From the preview's title bar the command gets the address of the panel, not of the file.
- A timeout must be told apart from other failures without comparing message texts.

## Done when

- Given three diagrams and the cursor in the second, then the second is first in the list.
- Given the user leaves the list, then nothing opens.
- Given a preview that times out twice for one file, then one offer.
- Given the button on the preview, then the previewed file opens.
