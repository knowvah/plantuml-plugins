/**
 * Tests drive a real markdown-it pipeline through a structural stand-in for
 * Eleventy's config object. `@11ty/eleventy` is an optional peer and is not
 * installed here; what matters is that the plugin registers the two hooks and
 * that the pair produces build-time SVG, which this exercises end to end.
 */
import MarkdownIt from 'markdown-it';
import type { MarkdownIt as MarkdownItInstance } from 'markdown-it';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPlantUmlCache } from '@knowvah/plantuml-markdown-it';
import eleventyPlantUml, { installPlantUmlFence } from './index.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const SYNTAX_ERROR = '@startuml\nclazz Foo {\n@enduml';

const fence = (info: string, body = GOOD) => '```' + info + '\n' + body + '\n```\n';

/** A structural stand-in for Eleventy's config, recording what got registered. */
function fakeEleventy() {
  let md: MarkdownItInstance | undefined;
  let preprocess:
    | ((data: unknown, content: string) => unknown)
    | undefined;
  const registered = { extensions: '', name: '' };

  const config = {
    amendLibrary(_name: 'md', cb: (md: MarkdownItInstance) => void) {
      md = new MarkdownIt();
      cb(md);
    },
    addPreprocessor(
      name: string,
      extensions: string,
      cb: (data: unknown, content: string) => unknown,
    ) {
      registered.name = name;
      registered.extensions = extensions;
      preprocess = cb;
    },
  };

  return {
    config,
    registered,
    /** The full Eleventy flow: preprocess the raw page, then render it. */
    async build(markdown: string): Promise<string> {
      await preprocess?.({}, markdown);
      return md!.render(markdown);
    },
    /** Render with no preprocess step — Eleventy 2.x. */
    renderOnly(markdown: string): string {
      return md!.render(markdown);
    },
    hasPreprocessor: () => preprocess !== undefined,
  };
}

function setup(options: Parameters<typeof eleventyPlantUml>[1] = {}) {
  const e = fakeEleventy();
  eleventyPlantUml(e.config, options);
  return e;
}

beforeEach(() => clearPlantUmlCache());

describe('plugin registration', () => {
  it('registers a markdown-it amendment and a preprocessor', () => {
    const e = setup();
    expect(e.hasPreprocessor()).toBe(true);
    expect(e.registered.extensions).toBe('md,markdown');
  });

  it('does not throw on Eleventy 2.x, which has no addPreprocessor', () => {
    const amendLibrary = vi.fn((_n: 'md', cb: (md: MarkdownItInstance) => void) =>
      cb(new MarkdownIt()),
    );
    expect(() => eleventyPlantUml({ amendLibrary })).not.toThrow();
    expect(amendLibrary).toHaveBeenCalledOnce();
  });
});

describe('build mode (criterion 1)', () => {
  it('emits inline svg for a plantuml fence', async () => {
    const html = await setup().build(fence('plantuml'));
    expect(html).toContain('<div class="plantuml-diagram">');
    expect(html).toContain('<svg');
    expect(html).not.toContain('<?xml');
  });

  it.each(['puml', 'uml'])('handles the %s alias', async (lang) => {
    expect(await setup().build(fence(lang))).toContain('<svg');
  });

  it('honors a custom wrapper class', async () => {
    const html = await setup({ wrapperClass: 'diag' }).build(fence('plantuml'));
    expect(html).toContain('<div class="diag">');
  });

  it('leaves other fences alone', async () => {
    const html = await setup().build('```js\nconst x = 1;\n```\n');
    expect(html).toContain('const x = 1;');
    expect(html).not.toContain('<svg');
  });

  it('leaves no-render fences as source', async () => {
    expect(await setup().build(fence('plantuml no-render'))).not.toContain('<svg');
  });
});

describe('client mode (criterion 2)', () => {
  it('emits the web component instead of inline svg', async () => {
    const html = await setup().build(fence('plantuml client'));
    expect(html).toContain('<plantuml-diagram');
    expect(html).not.toContain('<svg');
  });

  it('falls back to the web component without a preprocess pass', () => {
    const html = setup().renderOnly(fence('plantuml'));
    expect(html).toContain('<plantuml-diagram');
  });
});

describe('errors (criterion 3)', () => {
  it('emits an error panel and still builds with onError panel', async () => {
    const html = await setup({ onError: 'panel' }).build(
      fence('plantuml', SYNTAX_ERROR),
    );
    expect(html).toContain('plantuml-diagram-error');
    expect(html).not.toContain('<svg');
  });

  it('fails the build with onError throw', async () => {
    await expect(
      setup({ onError: 'throw' }).build(fence('plantuml', SYNTAX_ERROR)),
    ).rejects.toThrow();
  });
});

describe('installPlantUmlFence', () => {
  it('installs onto a caller-supplied markdown-it', () => {
    const md = new MarkdownIt();
    installPlantUmlFence(md);
    expect(md.render(fence('plantuml'))).toContain('<plantuml-diagram');
  });
});
