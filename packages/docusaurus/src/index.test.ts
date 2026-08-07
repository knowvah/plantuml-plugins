/**
 * The transformer runs over a real mdast tree built by remark + remark-mdx —
 * the same parser Docusaurus uses. Hand-built trees would not catch a mismatch
 * between what remark produces and what the visitor expects, which is the most
 * likely way this breaks.
 */
import { remark } from 'remark';
import remarkMdx from 'remark-mdx';
import { describe, expect, it } from 'vitest';
import type { Root } from 'mdast';
import remarkPlantUml from './index.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const SYNTAX_ERROR = '@startuml\nclazz Foo {\n@enduml';

const fence = (info: string, body = GOOD) => '```' + info + '\n' + body + '\n```\n';

/** Parse markdown to mdast and run the transformer over it. */
async function transform(
  markdown: string,
  options: Parameters<typeof remarkPlantUml>[0] = {},
): Promise<Root> {
  const tree = remark().use(remarkMdx).parse(markdown) as Root;
  await remarkPlantUml(options)(tree);
  return tree;
}

/** Every node type in the tree, in order. */
const kinds = (tree: Root) => tree.children.map((n) => n.type);

/** The first child, viewed as an MDX JSX element. */
function jsx(tree: Root, index = 0) {
  return tree.children[index] as unknown as {
    type: string;
    name: string;
    attributes: { name: string; value: unknown }[];
  };
}

function attrValue(node: ReturnType<typeof jsx>, name: string): unknown {
  return node.attributes.find((a) => a.name === name)?.value;
}

/** The SVG a build-mode element carries in dangerouslySetInnerHTML. */
function innerHtml(node: ReturnType<typeof jsx>): string {
  const value = attrValue(node, 'dangerouslySetInnerHTML') as { value: string };
  return value.value;
}

describe('build mode (criterion 1)', () => {
  it('replaces the code node with a JSX element carrying inline svg', async () => {
    const tree = await transform(fence('plantuml'));
    expect(kinds(tree)).toEqual(['mdxJsxFlowElement']);
    expect(jsx(tree).name).toBe('div');
    expect(innerHtml(jsx(tree))).toContain('<svg');
  });

  it('carries the wrapper class', async () => {
    const tree = await transform(fence('plantuml'), { wrapperClass: 'diag' });
    expect(attrValue(jsx(tree), 'className')).toBe('diag');
  });

  it('emits no xml prolog', async () => {
    const tree = await transform(fence('plantuml'));
    expect(innerHtml(jsx(tree))).not.toContain('<?xml');
  });

  it('auto-wraps bare source', async () => {
    const tree = await transform(fence('plantuml', 'A -> B'));
    expect(innerHtml(jsx(tree))).not.toContain('Welcome to PlantUML!');
  });

  it('leaves surrounding nodes in place', async () => {
    const tree = await transform(`# Title\n\n${fence('plantuml')}\n\nAfter.\n`);
    expect(kinds(tree)).toEqual(['heading', 'mdxJsxFlowElement', 'paragraph']);
  });
});

describe('aliases (criterion 2)', () => {
  it.each(['plantuml', 'puml', 'uml'])('handles %s', async (lang) => {
    const tree = await transform(fence(lang));
    expect(jsx(tree).name).toBe('div');
    expect(innerHtml(jsx(tree))).toContain('<svg');
  });

  it('leaves other languages as code nodes', async () => {
    const tree = await transform('```js\nconst x = 1;\n```\n');
    expect(kinds(tree)).toEqual(['code']);
  });

  it('respects a custom renderLanguage', async () => {
    const tree = await transform(fence('diagram'), {
      renderLanguage: 'diagram',
      aliases: [],
    });
    expect(kinds(tree)).toEqual(['mdxJsxFlowElement']);
  });
});

describe('no-render (criterion 3)', () => {
  it('leaves the code node untouched', async () => {
    const tree = await transform(fence('plantuml no-render'));
    expect(kinds(tree)).toEqual(['code']);
    expect((tree.children[0] as { value: string }).value).toBe(GOOD);
  });
});

describe('client mode (criterion 4)', () => {
  it('emits a PlantUmlDiagram element', async () => {
    const tree = await transform(fence('plantuml client'));
    expect(jsx(tree).name).toBe('PlantUmlDiagram');
  });

  it('passes the source as a string-literal expression attribute', async () => {
    const tree = await transform(fence('plantuml client'));
    const source = attrValue(jsx(tree), 'source') as { value: string };
    expect(JSON.parse(source.value)).toBe(GOOD);
  });

  it('passes the theme', async () => {
    const tree = await transform(fence('plantuml client theme=dark'));
    expect(attrValue(jsx(tree), 'theme')).toBe('dark');
  });

  it('honors a global client mode', async () => {
    const tree = await transform(fence('plantuml'), { mode: 'client' });
    expect(jsx(tree).name).toBe('PlantUmlDiagram');
  });
});

describe('multi-block fences (criterion 5, D8)', () => {
  const TWO = '@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml';

  it('emits one element per @startuml block', async () => {
    const tree = await transform(fence('plantuml', TWO));
    expect(kinds(tree)).toEqual(['mdxJsxFlowElement', 'mdxJsxFlowElement']);
  });

  it('renders both diagrams, not the first twice', async () => {
    const tree = await transform(fence('plantuml', TWO));
    expect(innerHtml(jsx(tree, 0))).toContain('>A<');
    expect(innerHtml(jsx(tree, 1))).toContain('>C<');
  });

  it('keeps later nodes correctly positioned after the expansion', async () => {
    const tree = await transform(`${fence('plantuml', TWO)}\nAfter.\n`);
    expect(kinds(tree)).toEqual([
      'mdxJsxFlowElement',
      'mdxJsxFlowElement',
      'paragraph',
    ]);
  });

  it('keeps two separate fences independent', async () => {
    const tree = await transform(
      `${fence('plantuml', TWO)}\n${fence('plantuml')}\n`,
    );
    expect(kinds(tree)).toHaveLength(3);
  });
});

describe('errors', () => {
  it('emits an error element with onError panel', async () => {
    const tree = await transform(fence('plantuml', SYNTAX_ERROR));
    expect(attrValue(jsx(tree), 'className')).toBe('plantuml-diagram-error');
    expect(attrValue(jsx(tree), 'role')).toBe('alert');
  });

  it('rejects with onError throw', async () => {
    await expect(
      transform(fence('plantuml', SYNTAX_ERROR), { onError: 'throw' }),
    ).rejects.toThrow();
  });
});
