// SPDX-License-Identifier: MIT
/**
 * Markdown-preview integration: contributes a markdown-it plugin so
 * ` ```plantuml ` fenced code blocks render as diagrams in VS Code's built-in
 * Markdown preview.
 *
 * No `vscode` dependency, so it is unit-testable with a plain markdown-it
 * instance; `extension.ts` returns `{ extendMarkdownIt }` from `activate()`.
 */
import type { MarkdownIt } from 'markdown-it';
import { plantumlMarkdown, type ClientEmitter } from '@knowvah/plantuml-markdown-it';
import { renderDiagram } from '@knowvah/plantuml-core/browser';

/**
 * Render every fence synchronously, through core's sync path.
 *
 * The Markdown preview gives an extension no asynchronous hook — `extendMarkdownIt`
 * hands over a markdown-it instance and nothing else — so the usual
 * preload-then-render split has nowhere to put its async half. It also runs no
 * client JavaScript, so a `<plantuml-diagram>` element could never hydrate (and
 * the preview's sanitizer would strip it anyway).
 *
 * The tradeoff is D8's: sync rendering shows the first `@startuml` block of a
 * multi-block fence and appends a note naming how many were skipped. `!include`
 * does not resolve here for the same reason — sync cannot fetch — and surfaces
 * as an error panel naming the include rather than as a wrong diagram.
 */
const renderInline: ClientEmitter = (source, theme, cfg) =>
  renderDiagram(source, { theme, wrapperClass: cfg.wrapperClass });

/**
 * VS Code's `extendMarkdownIt` contribution: install the PlantUML fence
 * renderer.
 *
 * VS Code caches the preview's markdown-it instance and rebuilds it only on
 * window reload, so this is called once. The theme is therefore passed as a
 * *resolver* the fence rule calls per render rather than a captured value, so a
 * changed `plantuml.preview.theme` is observed on the next preview render with
 * no reload. The default keeps the function usable in plain unit tests.
 */
export function extendMarkdownIt(
  md: MarkdownIt,
  resolveTheme: () => string = () => 'default',
): MarkdownIt {
  return md.use(plantumlMarkdown, {
    // Every fence goes through the emitter: client mode is what "render
    // synchronously, right now" means in this host.
    mode: 'client',
    emitClient: (source, theme, cfg) => {
      const live = resolveTheme();
      const effective = theme === 'default' && live !== 'default' ? live : theme;
      return renderInline(source, effective as typeof theme, cfg);
    },
  });
}
