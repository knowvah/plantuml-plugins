// SPDX-License-Identifier: MIT
/**
 * Markdown-preview integration: contributes a markdown-it plugin so
 * ` ```plantuml ` fenced code blocks render as diagrams in VS Code's built-in
 * Markdown preview.
 *
 * VS Code wants the HTML at once and runs no script of ours in the page, so
 * diagrams are drawn right here, with their includes read as they are needed.
 *
 * No `vscode` dependency, so it is unit-testable with a plain markdown-it
 * instance; `extension.ts` returns `{ extendMarkdownIt }` from `activate()`.
 */
import { dirname } from 'node:path';
import type { MarkdownIt } from 'markdown-it';
import {
  DEFAULT_ALIASES,
  DEFAULT_RENDER_LANGUAGE,
  parseFenceInfo,
  type ThemeName,
} from '@knowvah/plantuml-core';
import { plantumlMarkdown } from '@knowvah/plantuml-markdown-it';
import type { ElkBackend } from '@knowvah/plantuml-core/browser';
import { renderSource } from './render-source.js';

/** Read on every render, so that a changed setting needs no window reload. */
export interface MarkdownSettings {
  theme(): string;
  /** Whether to draw fences at all, or leave them to another extension. */
  enabled(): boolean;
  /** Loaded beforehand, because this preview cannot wait for it. */
  elk?: ElkBackend;
}

const DEFAULTS: MarkdownSettings = { theme: () => 'default', enabled: () => true };
const LANGUAGES = [DEFAULT_RENDER_LANGUAGE, ...DEFAULT_ALIASES];
/** Our own token type. Other PlantUML extensions look for `fence`. */
const CLAIMED = 'knowvah_plantuml';

/** The part of VS Code's render environment used here. */
interface PreviewEnv {
  currentDocument?: { scheme: string; fsPath: string };
}

function folderOf(env: unknown): string | undefined {
  const document = (env as PreviewEnv | undefined)?.currentDocument;
  return document?.scheme === 'file' ? dirname(document.fsPath) : undefined;
}

/**
 * Hide our fences from other PlantUML extensions. `jebbs.plantuml` takes them
 * in the last step of parsing, whichever extension loaded first, so this runs
 * right after the fences are found.
 */
function claimFences(md: MarkdownIt, enabled: () => boolean): void {
  md.core.ruler.after('block', CLAIMED, (state) => {
    if (!enabled()) return;
    for (const token of state.tokens) {
      if (token.type === 'fence' && LANGUAGES.includes(parseFenceInfo(token.info).lang)) {
        token.type = CLAIMED;
      }
    }
  });
  md.renderer.rules[CLAIMED] = (...args) => md.renderer.rules.fence!(...args);
}

/** VS Code's `extendMarkdownIt` contribution. It calls this once per window. */
export function extendMarkdownIt(
  md: MarkdownIt,
  settings: Partial<MarkdownSettings> = {},
): MarkdownIt {
  const { theme: configuredTheme, enabled, elk } = { ...DEFAULTS, ...settings };
  const original = md.renderer.rules.fence!;
  md.use(plantumlMarkdown, {
    // Client mode means "ask the emitter now", without a preload step.
    mode: 'client',
    emitClient: (source, fenceTheme, { wrapperClass }, env) => {
      const theme = fenceTheme === 'default' ? (configuredTheme() as ThemeName) : fenceTheme;
      return renderSource(source, { theme, wrapperClass, basePath: folderOf(env), elk });
    },
  });
  const ours = md.renderer.rules.fence!;
  md.renderer.rules.fence = (...args) => (enabled() ? ours : original)(...args);
  claimFences(md, enabled);
  return md;
}
