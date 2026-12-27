import { describe, expect, it } from 'vitest';
import { convertMarkdown, type Conversion } from './convert.js';

const FENCE = '```plantuml\nA --> B : hi\n```';

function convert(markdown: string): Promise<Conversion> {
  return convertMarkdown(markdown, { stem: 'README', basePath: process.cwd() });
}

function block(image: string, fence = FENCE): string {
  return [
    '<!-- plantuml:begin -->',
    image,
    '',
    '<details>',
    '<summary>Diagram source</summary>',
    '',
    fence,
    '',
    '</details>',
    '',
    '<!-- plantuml:end -->',
  ].join('\n');
}

const image = (n: number, alt = 'PlantUML diagram'): string =>
  `![${alt}](images/README.${n}.svg)`;

describe('wrapping fences', () => {
  it('puts the image above the collapsed source and touches nothing else', async () => {
    const out = await convert(`# Hi\n\n${FENCE}\n\nafter\n`);
    expect(out.markdown).toBe(`# Hi\n\n${block(image(1))}\n\nafter\n`);
    expect([...out.svgs.keys()]).toEqual(['README.1.svg']);
    expect(out.svgs.get('README.1.svg')).toMatch(/^<svg [\s\S]*<\/svg>\n<!-- .* -->\n$/);
    expect(out.problems).toEqual([]);
  });

  it('numbers images through the file, one per @startuml block', async () => {
    const two = '```puml\n@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml\n```';
    const out = await convert(`${two}\n\n${FENCE}\n`);
    expect(out.markdown).toBe(
      `${block(`${image(1)}\n\n${image(2)}`, two)}\n\n${block(image(3))}\n`,
    );
    expect([...out.svgs.keys()]).toEqual(['README.1.svg', 'README.2.svg', 'README.3.svg']);
  });

  it("uses each diagram's title as alt text, escaped", async () => {
    const fence = '```plantuml\ntitle Log [in]\\nflow\nA -> B\n```';
    const out = await convert(`${fence}\n`);
    expect(out.markdown).toContain('![Log \\[in\\] flow](images/README.1.svg)');
  });

  it('percent-encodes file names in links', async () => {
    const out = await convertMarkdown(`${FENCE}\n`, {
      stem: 'my (doc)',
      basePath: process.cwd(),
    });
    expect(out.markdown).toContain('](images/my%20%28doc%29.1.svg)');
    expect([...out.svgs.keys()]).toEqual(['my (doc).1.svg']);
  });

  it('keeps list indentation and blockquote prefixes on every line', async () => {
    const indented = FENCE.replace(/^/gm, '  ');
    const quoted = FENCE.replace(/^/gm, '> ');
    const out = await convert(`- item\n\n${indented}\n\n${quoted}\n`);
    const prefixed = (n: number, prefix: string): string =>
      block(image(n))
        .split('\n')
        .map((line) => (prefix + line).trimEnd())
        .join('\n');
    expect(out.markdown).toBe(
      `- item\n\n${prefixed(1, '  ')}\n\n${prefixed(2, '> ')}\n`,
    );
  });

  it('preserves CRLF line endings', async () => {
    const out = await convert(`x\r\n\r\n${FENCE.replaceAll('\n', '\r\n')}\r\n`);
    expect(out.markdown).toBe(`x\n\n${block(image(1))}\n`.replaceAll('\n', '\r\n'));
  });

  it('terminates a fence that ends the file without a newline', async () => {
    expect((await convert(FENCE)).markdown).toBe(`${block(image(1))}\n`);
  });
});

describe('fences left alone', () => {
  it.each([
    ['nested in a longer fence', `\`\`\`\`markdown\n${FENCE}\n\`\`\`\`\n`],
    ['an example of generated output', `\`\`\`\`markdown\n${block(image(1))}\n\`\`\`\`\n`],
    ['no-render', '```plantuml no-render\nA -> B\n```\n'],
    ['another language', '```js\nlet a;\n```\n'],
  ])('%s', async (_name, markdown) => {
    const out = await convert(markdown);
    expect(out).toEqual({ markdown, svgs: new Map(), problems: [] });
  });
});

describe('re-running', () => {
  it('is idempotent', async () => {
    const once = await convert(`a\n\n${FENCE}\n\n> ${FENCE.replaceAll('\n', '\n> ')}\n`);
    expect(once.svgs.size).toBe(2);
    expect(await convert(once.markdown)).toEqual(once);
  });

  it('accepts a block whose blank line before the end marker was removed', async () => {
    const tight = block(image(1)).replace('</details>\n\n', '</details>\n');
    const out = await convert(`${tight}\nafter\n`);
    expect(out.markdown).toBe(`${block(image(1))}\nafter\n`);
    expect(out.problems).toEqual([]);
  });

  it('renumbers when a diagram is inserted above', async () => {
    const out = await convert(`${FENCE}\n\n${block(image(1))}\n`);
    expect(out.markdown).toBe(`${block(image(1))}\n\n${block(image(2))}\n`);
  });

  it('unwraps a fence that has since been marked no-render', async () => {
    const fence = '```plantuml no-render\nA -> B\n```';
    const out = await convert(`${block(image(1), fence)}\n`);
    expect(out.markdown).toBe(`${fence}\n`);
    expect(out.svgs.size).toBe(0);
  });
});

it('applies the theme named on a fence', async () => {
  const themed = await convert('```plantuml theme=dark\nA -> B\n```\n');
  const plain = await convert('```plantuml\nA -> B\n```\n');
  expect(themed.markdown).toContain(image(1));
  expect(themed.svgs.get('README.1.svg')).not.toBe(plain.svgs.get('README.1.svg'));
});

describe('problems', () => {
  it('reports every broken diagram by line and leaves the markdown unchanged', async () => {
    const bad = '```plantuml\n@startuml\nthis is !! not plantuml\n@enduml\n```';
    const markdown = `${FENCE}\n\n${bad}\n\n${bad}\n`;
    const out = await convert(markdown);
    expect(out.markdown).toBe(markdown);
    expect(out.svgs.size).toBe(0);
    expect(out.problems.map((p) => p.line)).toEqual([5, 11]);
    expect(out.problems[0].message).toContain('syntax error');
  });

  it.each([
    ['an unclosed fence', '```plantuml\nA -> B\n', 1, 'not closed'],
    ['a fence on a list-marker line', '- ```plantuml\n  A -> B\n  ```\n', 1, 'own line'],
    ['begin without end', `<!-- plantuml:begin -->\n${FENCE}\n`, 1, 'plantuml:end'],
    ['end without begin', `${FENCE}\n<!-- plantuml:end -->\n`, 4, 'plantuml:begin'],
    ['nested begin', `<!-- plantuml:begin -->\n${block(image(1))}\n`, 1, 'plantuml:end'],
    ['two fences in one block', `${block(image(1), `${FENCE}\n\n${FENCE}`)}\n`, 1, 'found 2'],
    ['no fence in a block', `${block(image(1), '')}\n`, 1, 'found 0'],
  ])('reports %s', async (_name, markdown, line, message) => {
    const out = await convert(markdown);
    expect(out.problems).toHaveLength(1);
    expect(out.problems[0].line).toBe(line);
    expect(out.problems[0].message).toContain(message);
    expect(out.markdown).toBe(markdown);
  });
});
