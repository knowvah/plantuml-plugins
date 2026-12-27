/**
 * Finding PlantUML fences in Markdown, and rewriting them — pure text in, text
 * out.
 *
 * A rewritten fence sits in a generated block between two marker comments. The
 * fence inside stays the source of truth: parsing looks through the block to
 * the fence, and writing replaces the whole block, so a re-run never wraps
 * twice.
 *
 * Fences and markers are located with a CommonMark parser, not a regex, so an
 * example nested in a longer fence is left alone.
 */
import MarkdownIt from 'markdown-it';
import type { Token } from 'markdown-it';
import {
  DEFAULT_ALIASES,
  DEFAULT_RENDER_LANGUAGE,
  parseFenceInfo,
  type ThemeName,
} from '@knowvah/plantuml-core';

const BEGIN = '<!-- plantuml:begin -->';
const END = '<!-- plantuml:end -->';
const LANGUAGES = [DEFAULT_RENDER_LANGUAGE, ...DEFAULT_ALIASES];

/** Something the author has to fix, at a 1-based line. */
export interface Problem {
  line: number;
  message: string;
}

/** A 0-based, end-exclusive range of lines. */
interface LineRange {
  start: number;
  end: number;
}

export interface DiagramFence {
  /** 1-based line of the opening fence. */
  line: number;
  source: string;
  theme?: ThemeName;
  noRender: boolean;
  /** Indentation and `>` markers that every generated line must repeat. */
  prefix: string;
  /** The fence itself. */
  own: LineRange;
  /** What a rewrite replaces: the enclosing generated block, or the fence. */
  replaces: LineRange;
}

export interface ParsedMarkdown {
  /** Lines including their terminators. */
  lines: string[];
  fences: DiagramFence[];
  problems: Problem[];
}

interface OpenBlock {
  start: number;
  fences: DiagramFence[];
}

const parser = new MarkdownIt('commonmark');

/** Split at the same line breaks markdown-it normalizes, keeping each one. */
function splitLines(markdown: string): string[] {
  return markdown.match(/[^\r\n]*(?:\r\n?|\n)|[^\r\n]+$/g) ?? [];
}

function isClosed(token: Token, own: LineRange, lines: readonly string[]): boolean {
  const last = lines[own.end - 1].replace(/^[\s>]*/, '').trimEnd();
  return own.end - own.start > 1 && last.startsWith(token.markup) &&
    last === token.markup[0].repeat(last.length);
}

class BlockScanner {
  readonly fences: DiagramFence[] = [];
  readonly problems: Problem[] = [];
  private open: OpenBlock | undefined;

  constructor(private readonly lines: readonly string[]) {}

  visit(token: Token): void {
    if (token.map === null) return;
    const [start, end] = token.map;
    if (token.type === 'fence') this.fence(token, { start, end });
    if (token.type !== 'html_block') return;
    // Line by line: an HTML block runs to the next blank line, so a marker may
    // share one with the tag above it.
    token.content.split('\n').forEach((html, i) => {
      if (html.trim() === BEGIN) this.begin(start + i);
      if (html.trim() === END) this.end(start + i);
    });
  }

  finish(): void {
    if (this.open === undefined) return;
    this.problem(this.open.start, `this block has no matching ${END}.`);
    this.open = undefined;
  }

  private problem(line: number, message: string): void {
    this.problems.push({ line: line + 1, message });
  }

  private begin(line: number): void {
    this.finish();
    this.open = { start: line, fences: [] };
  }

  private end(line: number): void {
    if (this.open === undefined) {
      this.problem(line, `this marker has no matching ${BEGIN}.`);
      return;
    }
    const { start, fences } = this.open;
    this.open = undefined;
    if (fences.length !== 1) {
      this.problem(
        start,
        `a generated block must hold exactly one PlantUML fence, found ${fences.length}. ` +
          'Move other fences outside the markers.',
      );
      return;
    }
    fences[0].replaces = { start, end: line + 1 };
  }

  private fence(token: Token, own: LineRange): void {
    const info = parseFenceInfo(token.info);
    if (!LANGUAGES.includes(info.lang)) return;
    const opening = this.lines[own.start];
    const prefix = opening.slice(0, opening.indexOf(token.markup));
    if (!/^[\s>]*$/.test(prefix)) {
      this.problem(own.start, 'put this fence on its own line, not beside a list marker.');
      return;
    }
    if (!isClosed(token, own, this.lines)) {
      this.problem(own.start, 'this fence is not closed.');
      return;
    }
    const fence: DiagramFence = {
      line: own.start + 1,
      source: token.content,
      theme: info.theme,
      noRender: info.noRender,
      prefix,
      own,
      replaces: own,
    };
    this.fences.push(fence);
    this.open?.fences.push(fence);
  }
}

/** True when the document has at least one fence that should show an image. */
export function hasDiagrams(markdown: string): boolean {
  return parseMarkdown(markdown).fences.some((fence) => !fence.noRender);
}

export function parseMarkdown(markdown: string): ParsedMarkdown {
  const lines = splitLines(markdown);
  const scanner = new BlockScanner(lines);
  for (const token of parser.parse(markdown, {})) scanner.visit(token);
  scanner.finish();
  return { lines, fences: scanner.fences, problems: scanner.problems };
}

function generatedBlock(fenceLines: string[], fence: DiagramFence, imageMarkup: string): string[] {
  const own = (line: string): string => (fence.prefix + line).trimEnd();
  return [
    ...[BEGIN, ...imageMarkup.split('\n')].map(own),
    ...['', '<details>', '<summary>Diagram source</summary>', ''].map(own),
    ...fenceLines,
    // The blank line ends the </details> HTML block. Without it, Markdown
    // directly below the marker would be taken as raw HTML.
    ...['', '</details>', '', END].map(own),
  ];
}

/**
 * Rewrite each fence as a generated block showing `imageMarkup`. A fence with
 * no entry is written back bare.
 */
export function writeMarkdown(
  { lines, fences }: ParsedMarkdown,
  imageMarkup: ReadonlyMap<DiagramFence, string>,
): string {
  const eol = lines[0]?.match(/[\r\n]+$/)?.[0] ?? '\n';
  const out: string[] = [];
  let next = 0;
  for (const fence of fences) {
    const original = lines.slice(fence.own.start, fence.own.end);
    const markup = imageMarkup.get(fence);
    out.push(...lines.slice(next, fence.replaces.start));
    if (markup === undefined) {
      out.push(...original);
    } else {
      const bare = original.map((line) => line.replace(/[\r\n]+$/, ''));
      out.push(...generatedBlock(bare, fence, markup).map((line) => line + eol));
    }
    next = fence.replaces.end;
  }
  out.push(...lines.slice(next));
  return out.join('');
}
