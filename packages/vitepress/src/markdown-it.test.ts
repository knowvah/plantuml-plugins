/**
 * Drives a real markdown-it instance through the VitePress wiring. `vitepress`
 * is an optional peer and is not installed; the config object and Vite plugin
 * are exercised structurally, which is where this package's own logic lives.
 */
import MarkdownIt from 'markdown-it';
import type { MarkdownIt as MarkdownItInstance } from 'markdown-it';
import { beforeEach, describe, expect, it } from 'vitest';
import vitepressPlantUml, {
  clearPlantUmlCache,
  installPlantUmlFence,
  withPlantUml,
  type PlantUmlMarkdownOptions,
} from './index.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const fence = (info: string, body = GOOD) => '```' + info + '\n' + body + '\n```\n';

/** Run a config produced by withPlantUml the way VitePress would. */
async function buildWith(
  markdown: string,
  options: PlantUmlMarkdownOptions = {},
): Promise<string> {
  const config = withPlantUml({} as Record<string, unknown>, options);
  const md = new MarkdownIt();
  (config.markdown as { config: (md: unknown) => void }).config(md);

  const [plugin] = (config.vite as { plugins: unknown[] }).plugins as {
    transform(code: string, id: string): Promise<null>;
  }[];
  await plugin.transform(markdown, '/docs/page.md');
  return md.render(markdown);
}

beforeEach(() => clearPlantUmlCache());

describe('withPlantUml — build mode (criterion 1)', () => {
  it('renders a plantuml fence to inline svg', async () => {
    const html = await buildWith(fence('plantuml'));
    expect(html).toContain('<div class="plantuml-diagram">');
    expect(html).toContain('<svg');
    expect(html).not.toContain('<?xml');
  });

  it.each(['puml', 'uml'])('handles the %s alias', async (lang) => {
    expect(await buildWith(fence(lang))).toContain('<svg');
  });

  it('leaves other languages as code blocks', async () => {
    const html = await buildWith('```js\nconst x = 1;\n```\n');
    expect(html).toContain('const x = 1;');
    expect(html).not.toContain('<svg');
  });
});

describe('fence options survive VitePress info handling (criterion 2)', () => {
  it('applies a space-separated theme=dark', async () => {
    const html = await buildWith(fence('plantuml theme=dark'));
    expect(html).toContain('<svg');
    expect(html).not.toContain('plantuml-diagram-error');
  });

  it('renders theme=dark differently from the default theme', async () => {
    const dark = await buildWith(fence('plantuml theme=dark'));
    clearPlantUmlCache();
    const light = await buildWith(fence('plantuml'));
    expect(dark).not.toBe(light);
  });

  it('still renders when VitePress has stripped a {…} line-highlight suffix', async () => {
    // VitePress removes the braces before a plugin sees the info-string, so what
    // arrives is a bare language. It must not be mistaken for an option.
    const html = await buildWith(fence('plantuml'));
    expect(html).toContain('<svg');
  });
});

describe('client mode (criterion 3)', () => {
  it('emits the web component instead of inline svg', async () => {
    const html = await buildWith(fence('plantuml client'));
    expect(html).toContain('<plantuml-diagram');
    expect(html).not.toContain('<svg');
  });

  it('honors a global client mode', async () => {
    expect(await buildWith(fence('plantuml'), { mode: 'client' })).toContain(
      '<plantuml-diagram',
    );
  });
});

describe('withPlantUml composition', () => {
  it('preserves an existing markdown.config hook', async () => {
    let called = false;
    const config = withPlantUml({
      markdown: { config: () => (called = true) },
    } as Record<string, unknown>);
    (config.markdown as { config: (md: unknown) => void }).config(new MarkdownIt());
    expect(called).toBe(true);
  });

  it('appends to existing vite plugins rather than replacing them', () => {
    const existing = { name: 'other' };
    const config = withPlantUml({ vite: { plugins: [existing] } } as Record<
      string,
      unknown
    >);
    const plugins = (config.vite as { plugins: unknown[] }).plugins;
    expect(plugins).toHaveLength(2);
    expect(plugins[0]).toBe(existing);
  });

  it('mutates and returns the same config object', () => {
    const config = {} as Record<string, unknown>;
    expect(withPlantUml(config)).toBe(config);
  });

  it('the preload plugin runs before VitePress own markdown transform', () => {
    const config = withPlantUml({} as Record<string, unknown>);
    const [plugin] = (config.vite as { plugins: { enforce: string }[] }).plugins;
    expect(plugin.enforce).toBe('pre');
  });

  it('ignores non-markdown module ids', async () => {
    const config = withPlantUml({} as Record<string, unknown>);
    const [plugin] = (config.vite as { plugins: unknown[] }).plugins as {
      transform(code: string, id: string): Promise<null>;
    }[];
    await expect(plugin.transform(fence('plantuml'), '/src/app.ts')).resolves.toBeNull();
  });
});

describe('the default export (markdown.config fragment)', () => {
  it('installs the fence rule', () => {
    const md = new MarkdownIt();
    vitepressPlantUml().config(md);
    expect(md.render(fence('plantuml'))).toContain('<plantuml-diagram');
  });

  it('installPlantUmlFence works standalone', () => {
    const md: MarkdownItInstance = new MarkdownIt();
    installPlantUmlFence(md, { wrapperClass: 'diag' });
    expect(md.render(fence('plantuml client'))).toContain('wrapper-class="diag"');
  });
});
