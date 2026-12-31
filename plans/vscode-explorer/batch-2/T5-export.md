# T5: export in the background, with Cancel

**Issue:** #23. **Rollback:** Reversible. **Observability:** the duration, and node and edge counts, are returned for T7 to log.

## Task

Add the `xdot` request ([contract](../contracts.md#worker-requests)): one page of one diagram, with the extension's
`Includes`. Its limit is 2 hours, apart from the preview's setting.

- **Write:** `packages/vscode/src/render-service.ts`, `render-worker.ts`, a module for the export's messages, tests
- **Read:** dot: `layout-service.ts`; [decisions.md](../decisions.md#d5-types)

## Take care with

- Turn `unsupported` into a message that lists the supported types. For a type that is in that list, the cause is the ELK
  layout; say that instead.
- An empty diagram is a graph without nodes. Give the message "The diagram is empty."
- A thread has a smaller stack than the process `dot-vscode` uses. A chain of 3,000 components worked with the default. If
  a deep diagram fails, set `resourceLimits.stackSizeMb`, and journal the number.
- Send the xdot to the page as bytes, and hand the buffer over instead of copying it. It can be 14 MB.

## Done when

- Given a component diagram, then its graph; given page 2 of two, then the second page.
- Given an abort, then the thread ends within a second.
- Given a chain of 3,000 components, then a graph and no stack overflow.
- Given a mind map, then a message with the supported types; given `!pragma layout elk`, then one about ELK.
- Given a syntax error, then its message with its line in the file.
