/**
 * Tests drive a real markdown-it instance — no mocked renderer. The fence rule
 * is only interesting in the context of the rules it overrides and delegates
 * to, and a mock would assert that this file agrees with itself.
 */
import MarkdownIt from 'markdown-it';
import type { MarkdownIt as MarkdownItInstance } from 'markdown-it';
import { beforeEach, describe, expect, it } from 'vitest';
import plantumlMarkdown, {
  clearPlantUmlCache,
  emitPlantUmlElement,
  preloadPlantUml,
  type PlantUmlMarkdownOptions,
} from './index.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const SYNTAX_ERROR = '@startuml\nclazz Foo {\n@enduml';

function fence(lang: string, body = GOOD): string {
  return ['```' + lang, body, '```'].join('\n');
}

/** A markdown-it with the plugin installed. */
function makeMd(opts: PlantUmlMarkdownOptions = {}): MarkdownItInstance {
  return new MarkdownIt().use(plantumlMarkdown, opts);
}

/** Preload then render — the build-time path a host adapter drives. */
async function build(
  markdown: string,
  opts: PlantUmlMarkdownOptions = {},
): Promise<string> {
  const md = makeMd(opts);
  await preloadPlantUml(md, markdown, opts);
  return md.render(markdown);
}

beforeEach(() => clearPlantUmlCache());

describe('build mode (criterion 1)', () => {
  it('emits inline svg inside the wrapper div', async () => {
    const html = await build(fence('plantuml'));
    expect(html).toContain('<div class="plantuml-diagram">');
    expect(html).toContain('<svg');
    expect(html).not.toContain('<?xml');
  });

  it('does not leave the fence as a code block', async () => {
    expect(await build(fence('plantuml'))).not.toContain('<code');
  });

  it('honors a custom wrapper class', async () => {
    const html = await build(fence('plantuml'), { wrapperClass: 'diag' });
    expect(html).toContain('<div class="diag">');
  });

  it('renders a per-fence theme', async () => {
    const html = await build(fence('plantuml theme=dark'));
    expect(html).toContain('<svg');
  });

  it('emits one div per @startuml block (D8)', async () => {
    const two = '@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml';
    const html = await build(fence('plantuml', two));
    expect(html.match(/<div class="plantuml-diagram">/g)).toHaveLength(2);
  });

  it('renders surrounding markdown normally', async () => {
    const html = await build(`# Title\n\n${fence('plantuml')}\n\nAfter.`);
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<p>After.</p>');
  });
});

describe('aliases (criterion 2)', () => {
  it.each(['plantuml', 'puml', 'uml'])('%s renders identically', async (lang) => {
    const html = await build(fence(lang));
    expect(html).toContain('<div class="plantuml-diagram">');
    expect(html).toContain('<svg');
  });

  it('leaves an unrelated language alone', async () => {
    const html = await build('```js\nconst a = 1;\n```');
    expect(html).toContain('<code');
    expect(html).not.toContain('<svg');
  });

  it('respects a custom renderLanguage', async () => {
    const html = await build(fence('diagram'), {
      renderLanguage: 'diagram',
      aliases: [],
    });
    expect(html).toContain('<svg');
  });

  it('drops the default aliases when aliases is empty', async () => {
    const html = await build(fence('puml'), {
      renderLanguage: 'plantuml',
      aliases: [],
    });
    expect(html).toContain('<code');
    expect(html).not.toContain('<svg');
  });
});

describe('no-render (criterion 3)', () => {
  it('leaves the fence as a code block', async () => {
    const html = await build(fence('plantuml no-render'));
    expect(html).toContain('<code');
    expect(html).toContain('@startuml');
    expect(html).not.toContain('<svg');
  });

  it('delegates to an existing fence rule rather than replacing it', async () => {
    const md = new MarkdownIt();
    md.renderer.rules.fence = () => '<!-- host fence -->';
    md.use(plantumlMarkdown);
    expect(md.render(fence('plantuml no-render'))).toContain('<!-- host fence -->');
  });

  it('delegates non-PlantUML fences to the existing rule too', async () => {
    const md = new MarkdownIt();
    md.renderer.rules.fence = () => '<!-- host fence -->';
    md.use(plantumlMarkdown);
    expect(md.render('```js\nx\n```')).toContain('<!-- host fence -->');
  });
});

describe('client mode (criterion 4)', () => {
  it('emits a plantuml-diagram element carrying the source', async () => {
    const html = await build(fence('plantuml client'));
    expect(html).toContain('<plantuml-diagram');
    expect(html).toContain('A -&gt; B');
    expect(html).not.toContain('<svg');
  });

  it('honors a global client mode', async () => {
    const html = await build(fence('plantuml'), { mode: 'client' });
    expect(html).toContain('<plantuml-diagram');
  });

  it('lets a per-fence build override a global client mode', async () => {
    const html = await build(fence('plantuml build'), { mode: 'client' });
    expect(html).toContain('<svg');
  });

  it('carries theme and wrapper-class attributes', async () => {
    const html = await build(fence('plantuml client theme=dark'), {
      wrapperClass: 'diag',
    });
    expect(html).toContain('theme="dark"');
    expect(html).toContain('wrapper-class="diag"');
  });

  it('escapes the source into the attribute', () => {
    const out = emitPlantUmlElement('A -> "B" & <C>', 'default', {
      renderLanguage: 'plantuml',
      aliases: [],
      mode: 'client',
      theme: 'default',
      wrapperClass: 'plantuml-diagram',
      onError: 'panel',
    });
    expect(out).toContain('&quot;B&quot;');
    expect(out).toContain('&amp;');
    expect(out).toContain('&lt;C&gt;');
  });

  it('accepts a custom emitter', async () => {
    const html = await build(fence('plantuml client'), {
      emitClient: (source) => `<my-diagram>${source.length}</my-diagram>`,
    });
    expect(html).toContain('<my-diagram>');
  });
});

describe('errors (criterion 5)', () => {
  it('renders an error panel for invalid source', async () => {
    const html = await build(fence('plantuml', SYNTAX_ERROR));
    expect(html).toContain('plantuml-diagram-error');
    expect(html).toContain('likely a syntax error');
    expect(html).not.toContain('<svg');
  });

  it('rejects during preload when onError is throw', async () => {
    const md = makeMd({ onError: 'throw' });
    const src = fence('plantuml', SYNTAX_ERROR);
    await expect(
      preloadPlantUml(md, src, { onError: 'throw' }),
    ).rejects.toThrow();
  });
});

describe('the preload/render cache', () => {
  it('falls back to the client element when the host never preloaded', () => {
    const md = makeMd();
    const html = md.render(fence('plantuml'));
    expect(html).toContain('<plantuml-diagram');
    expect(html).not.toContain('<svg');
  });

  it('is keyed so a different theme does not reuse a render', async () => {
    const md = makeMd();
    const light = fence('plantuml');
    await preloadPlantUml(md, light);
    const dark = fence('plantuml theme=dark');
    // Not preloaded under the dark key, so it must not serve the light render.
    expect(md.render(dark)).toContain('<plantuml-diagram');
  });

  it('clearPlantUmlCache drops preloaded renders', async () => {
    const md = makeMd();
    const src = fence('plantuml');
    await preloadPlantUml(md, src);
    expect(md.render(src)).toContain('<svg');
    clearPlantUmlCache();
    expect(md.render(src)).toContain('<plantuml-diagram');
  });

  it('skips no-render and client fences during preload', async () => {
    const md = makeMd();
    const src = `${fence('plantuml no-render')}\n\n${fence('plantuml client')}`;
    await expect(preloadPlantUml(md, src)).resolves.toBeUndefined();
  });

  it('preloading the same document twice is a no-op', async () => {
    const md = makeMd();
    const src = fence('plantuml');
    await preloadPlantUml(md, src);
    await preloadPlantUml(md, src);
    expect(md.render(src)).toContain('<svg');
  });
});
