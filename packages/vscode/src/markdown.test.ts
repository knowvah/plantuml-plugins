/**
 * Drives a real markdown-it instance, the way VS Code's Markdown preview does.
 */
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { extendMarkdownIt } from './markdown.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const fence = (info: string, body = GOOD) => '```' + info + '\n' + body + '\n```\n';

function render(info: string, body = GOOD, theme = () => 'default'): string {
  return extendMarkdownIt(new MarkdownIt(), theme).render(fence(info, body));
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

describe('errors are visible (criterion 5)', () => {
  it('renders an error panel for invalid source', () => {
    const out = render('plantuml', '@startuml\nclazz Foo {\n@enduml');
    expect(out).toContain('plantuml-diagram-error');
    expect(out).not.toContain('<svg');
  });

  it('names an unresolvable include instead of showing a wrong diagram', () => {
    const out = render('plantuml', '@startuml\n!include <C4/C4_Context.puml>\n@enduml');
    expect(out).toContain('C4/C4_Context.puml');
    expect(out).not.toContain('Welcome to PlantUML!');
  });
});

describe('multi-block fences note what was skipped (D8)', () => {
  it('renders the first block and says how many were skipped', () => {
    const out = render('plantuml', '@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml');
    expect(out).toContain('<svg');
    expect(out).toContain('1 more was skipped');
  });
});

describe('live theme resolution', () => {
  it('reads the theme resolver per render, not once at install', () => {
    let theme = 'default';
    const md = extendMarkdownIt(new MarkdownIt(), () => theme);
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
