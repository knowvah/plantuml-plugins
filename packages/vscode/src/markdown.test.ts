/**
 * Drives a real markdown-it instance, the way VS Code's Markdown preview does.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import MarkdownIt, { type MarkdownIt as MarkdownItInstance } from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { loadElk } from '@knowvah/plantuml-core/browser';
import { extendMarkdownIt } from './markdown.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const fence = (info: string, body = GOOD) => '```' + info + '\n' + body + '\n```\n';

function render(info: string, body = GOOD, theme = () => 'default'): string {
  return extendMarkdownIt(new MarkdownIt(), { theme }).render(fence(info, body));
}

describe('markdown preview rendering (criterion 4)', () => {
  it('renders a plantuml fence to inline svg synchronously', () => {
    const out = render('plantuml');
    expect(out).toContain('<svg');
    expect(out).not.toContain('<plantuml-diagram');
  });

  it.each(['puml', 'uml'])('handles the %s alias', (lang) => {
    expect(render(lang)).toContain('<svg');
  });

  it('needs no preload pass — the preview has no async hook', () => {
    // Rendered straight from md.render with nothing awaited beforehand.
    expect(render('plantuml')).toContain('<svg');
  });

  it('auto-wraps bare source', () => {
    const out = render('plantuml', 'A -> B');
    expect(out).toContain('<svg');
    expect(out).not.toContain('Welcome to PlantUML!');
  });

  it('leaves other languages alone', () => {
    const out = extendMarkdownIt(new MarkdownIt()).render('```js\nconst x = 1;\n```\n');
    expect(out).toContain('const x = 1;');
    expect(out).not.toContain('<svg');
  });

  it('leaves no-render fences as source', () => {
    expect(render('plantuml no-render')).not.toContain('<svg');
  });
});

it('draws a diagram with the ELK layout', async () => {
  const md = extendMarkdownIt(new MarkdownIt(), { elk: await loadElk() });
  const out = md.render(fence('plantuml', '@startuml\n!pragma layout elk\n[a] --> [b]\n@enduml'));
  expect(out).toContain('<svg');
  expect(out).not.toContain('plantuml-diagram-error');
});

describe('errors are visible (criterion 5)', () => {
  it('renders an error panel for invalid source', () => {
    const out = render('plantuml', '@startuml\nclazz Foo {\n@enduml');
    expect(out).toContain('plantuml-diagram-error');
    expect(out).not.toContain('<svg');
  });

  it('names an include it cannot find instead of showing a wrong diagram', () => {
    const out = render('plantuml', '@startuml\n!include <awslib14/AWSCommon>\n@enduml');
    expect(out).toContain('!include &lt;awslib14/AWSCommon&gt; is not in the built-in libraries: archimate, bootstrap, C4, cloudinsight, cloudogu.');
    expect(out).not.toContain('Welcome to PlantUML!');
  });
});

describe('includes', () => {
  it('draws a library include', () => {
    const out = render('plantuml', '@startuml\n!include <C4/C4_Context>\nPerson(p, "Pat")\n@enduml');
    expect(out).toContain('Pat');
    expect(out).toContain('person');
    expect(out).not.toContain('plantuml-diagram-error');
  });

  it('reads a local include from the folder of the previewed document', () => {
    const folder = mkdtempSync(join(tmpdir(), 'plantuml-md-'));
    writeFileSync(join(folder, 'shared.iuml'), 'Included -> Bob\n');
    const env = { currentDocument: { scheme: 'file', fsPath: join(folder, 'doc.md') } };
    const md = extendMarkdownIt(new MarkdownIt());
    const out = md.render(fence('plantuml', '@startuml\n!include shared.iuml\n@enduml'), env);
    rmSync(folder, { recursive: true });
    expect(out).toContain('Included');
    expect(out).toContain('<svg');
  });
});

describe('with jebbs.plantuml installed', () => {
  /** What that extension does: it retypes fences in the last step of parsing. */
  const jebbs = (md: MarkdownItInstance) => {
    md.renderer.rules.plantuml = () => '<img alt="jebbs">';
    md.core.ruler.push('plantuml', (state) => {
      for (const token of state.tokens) {
        if (token.type === 'fence' && token.info === 'plantuml') token.type = 'plantuml';
      }
    });
    return md;
  };

  it.each([
    ['before', () => extendMarkdownIt(jebbs(new MarkdownIt()))],
    ['after', () => jebbs(extendMarkdownIt(new MarkdownIt()))],
  ])('draws the fence when it loaded %s ours', (_order, create) => {
    const out = create().render(fence('plantuml'));
    expect(out).toContain('<svg');
    expect(out).not.toContain('jebbs');
  });

  it('leaves the fence to it when turned off', () => {
    const md = extendMarkdownIt(jebbs(new MarkdownIt()), { enabled: () => false });
    expect(md.render(fence('plantuml'))).toBe('<img alt="jebbs">');
  });
});

describe('when turned off', () => {
  it('shows the fence as code, and draws it once turned on again', () => {
    let enabled = false;
    const md = extendMarkdownIt(new MarkdownIt(), { enabled: () => enabled });
    expect(md.render(fence('plantuml'))).toBe(new MarkdownIt().render(fence('plantuml')));
    enabled = true;
    expect(md.render(fence('plantuml'))).toContain('<svg');
  });
});

describe('fences with several diagrams', () => {
  it('draws each one', () => {
    const out = render('plantuml', '@startuml\nAnn -> Ben\n@enduml\n@startuml\nCat -> Dan\n@enduml');
    expect(out.match(/<svg/g)).toHaveLength(2);
    expect(out).toContain('Dan');
    expect(out).not.toContain('skipped');
  });

  it('draws the good ones beside the error for a bad one', () => {
    const out = render('plantuml', '@startuml\nclazz Foo {\n@enduml\n@startuml\nCat -> Dan\n@enduml');
    expect(out.match(/plantuml-diagram-error/g)).toHaveLength(1);
    expect(out.match(/<svg/g)).toHaveLength(1);
  });
});

describe('live theme resolution', () => {
  it('reads the theme resolver per render, not once at install', () => {
    let theme = 'default';
    const md = extendMarkdownIt(new MarkdownIt(), { theme: () => theme });
    const light = md.render(fence('plantuml'));
    theme = 'dark';
    const dark = md.render(fence('plantuml'));
    expect(dark).not.toBe(light);
  });

  it('lets a per-fence theme win over the setting', () => {
    const out = render('plantuml theme=sketchy', GOOD, () => 'dark');
    expect(out).toContain('<svg');
  });
});
