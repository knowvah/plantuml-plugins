/**
 * @vitest-environment jsdom
 *
 * Exercises the **built** bundle and the **shipped** bridge.js, loaded the way
 * JCEF loads them: two plain <script> evaluations against a bare document, with
 * no module loader and no network. Nothing here imports plantuml-core — that
 * would test the source and leave the artifact the plugin actually ships
 * unverified, which is the failure this whole task is guarding against.
 *
 * Playwright is not in this workspace, so jsdom is the harness (the task allows
 * either).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const RES = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'src',
  'main',
  'resources',
  'plantuml',
);

const read = (name) => readFileSync(join(RES, name), 'utf8');

const GOOD = '@startuml\nA -> B\n@enduml';
const SYNTAX_ERROR = '@startuml\nclazz Foo {\n@enduml';

/** Evaluate a resource in global scope, exactly as a <script> tag would. */
function loadScript(name) {
  // eslint-disable-next-line no-eval
  (0, eval)(read(name));
}

beforeAll(() => {
  loadScript('plantuml-bundle.js');
  loadScript('bridge.js');
  // bridge.js auto-starts its mutation-driven renderer. Every suite below
  // drives rendering explicitly, so the driver is switched off here and tested
  // on its own terms in the last block.
  window.PlantUmlBridge.stop();
});

beforeEach(() => {
  document.body.innerHTML = '';
  window.PlantUmlBridge.setIncludeStore({});
});

describe('the committed bundle (criterion 1)', () => {
  it('has a sha256 sidecar matching its actual contents', () => {
    const actual = createHash('sha256')
      .update(readFileSync(join(RES, 'plantuml-bundle.js')))
      .digest('hex');
    expect(read('plantuml-bundle.js.sha256').trim().split(/\s+/)[0]).toBe(actual);
  });

  it('is a self-contained IIFE that needs no module loader', () => {
    const src = read('plantuml-bundle.js');
    expect(src.startsWith('(()=>{')).toBe(true);
    // Grepping for `import`/`require` cannot work here: the minified engine
    // carries both as ordinary string literals (PlantUML parses the keyword
    // " from ", and one diagnostic message quotes a stdlibRegistry example).
    // Compiling as a classic script is the real check — statement-level ESM
    // syntax throws, string literals do not.
    expect(() => new Function(src)).not.toThrow();
  });

  it('defines the renderer on window', () => {
    expect(typeof window.PlantUmlCore.renderDiagram).toBe('function');
  });

  it('exposes exactly the names Kotlin calls', () => {
    expect(Object.keys(window.PlantUmlBridge).sort()).toEqual([
      'renderAll',
      'renderInto',
      'setIncludeStore',
      'start',
      'stop',
    ]);
  });
});

describe('renderInto (criterion 2)', () => {
  it('puts an svg in the target element', () => {
    const el = document.createElement('div');
    document.body.append(el);
    window.PlantUmlBridge.renderInto(el, GOOD);
    expect(el.querySelector('svg')).not.toBeNull();
  });

  it('auto-wraps bare source', () => {
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, 'A -> B');
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.innerHTML).not.toContain('Welcome to PlantUML!');
  });

  it('replaces previous content on a second render', () => {
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, GOOD);
    window.PlantUmlBridge.renderInto(el, '@startuml\nCharlie -> Dana\n@enduml');
    expect(el.textContent).toContain('Charlie');
    expect(el.querySelectorAll('svg')).toHaveLength(1);
  });

  it('accepts a theme', () => {
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, GOOD, { theme: 'dark' });
    expect(el.querySelector('svg')).not.toBeNull();
  });

  it('ignores a null element rather than throwing into JCEF', () => {
    expect(() => window.PlantUmlBridge.renderInto(null, GOOD)).not.toThrow();
  });
});

describe('the ELK layout', () => {
  const ELK = '@startuml\n!pragma layout elk\n[elkOne] --> [elkTwo]\n@enduml';
  const PANEL = '.plantuml-diagram-error';

  it('draws the diagram once ELK is loaded, and at once from then on', async () => {
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, ELK);
    await vi.waitFor(() => expect(el.querySelector('svg')).not.toBeNull());
    expect(el.textContent).toContain('elkOne');

    const second = document.createElement('div');
    window.PlantUmlBridge.renderInto(second, ELK);
    expect(second.querySelector('svg')).not.toBeNull();
  });

  it('does not put an old diagram over a newer one', async () => {
    loadScript('bridge.js'); // A new bridge, which has not loaded ELK yet.
    window.PlantUmlBridge.stop();
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, ELK);
    expect(el.querySelector(PANEL)).not.toBeNull();
    window.PlantUmlBridge.renderInto(el, GOOD);
    const other = document.createElement('div');
    window.PlantUmlBridge.renderInto(other, ELK);
    await vi.waitFor(() => expect(other.querySelector('svg')).not.toBeNull());
    expect(el.textContent).not.toContain('elkOne');
  });

  it('keeps the panel of a diagram that is wrong', async () => {
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, SYNTAX_ERROR);
    await window.PlantUmlCore.loadElk();
    expect(el.querySelector(PANEL)).not.toBeNull();
  });
});

describe('renderAll (criterion 3)', () => {
  const fenceHtml = (lang, body = 'A -&gt; B') =>
    `<pre><code class="language-${lang}">${body}</code></pre>`;

  it.each(['plantuml', 'puml', 'uml'])('replaces a %s fence with svg', (lang) => {
    document.body.innerHTML = fenceHtml(lang);
    window.PlantUmlBridge.renderAll(document);
    expect(document.querySelector('pre')).toBeNull();
    expect(document.querySelector('svg')).not.toBeNull();
  });

  it('wraps each diagram in the wrapper class', () => {
    document.body.innerHTML = fenceHtml('plantuml');
    window.PlantUmlBridge.renderAll(document);
    expect(document.querySelector('.plantuml-diagram')).not.toBeNull();
  });

  it('leaves other languages alone', () => {
    document.body.innerHTML = fenceHtml('js', 'const a = 1;');
    window.PlantUmlBridge.renderAll(document);
    expect(document.querySelector('pre')).not.toBeNull();
    expect(document.querySelector('svg')).toBeNull();
  });

  it('handles several fences in one document', () => {
    document.body.innerHTML = fenceHtml('plantuml') + fenceHtml('puml');
    window.PlantUmlBridge.renderAll(document);
    expect(document.querySelectorAll('svg')).toHaveLength(2);
  });

  it('scopes to the given root', () => {
    document.body.innerHTML = `<div id="a">${fenceHtml('plantuml')}</div><div id="b">${fenceHtml('plantuml')}</div>`;
    window.PlantUmlBridge.renderAll(document.getElementById('a'));
    expect(document.querySelectorAll('svg')).toHaveLength(1);
    expect(document.querySelectorAll('#b pre')).toHaveLength(1);
  });

  it('defaults to the whole document', () => {
    document.body.innerHTML = fenceHtml('plantuml');
    window.PlantUmlBridge.renderAll();
    expect(document.querySelector('svg')).not.toBeNull();
  });

  it('decodes the entities the markdown renderer escaped', () => {
    document.body.innerHTML = fenceHtml('plantuml', '@startuml\nA -&gt; B\n@enduml');
    window.PlantUmlBridge.renderAll(document);
    expect(document.querySelector('svg')).not.toBeNull();
  });
});

describe('failures are visible (criterion 4)', () => {
  it('renders an error panel for a syntax error, never a blank region', () => {
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, SYNTAX_ERROR);
    expect(el.querySelector('.plantuml-diagram-error')).not.toBeNull();
    expect(el.querySelector('svg')).toBeNull();
    expect(el.innerHTML).not.toContain('width="0px"');
  });

  it('does the same through renderAll', () => {
    document.body.innerHTML = `<pre><code class="language-plantuml">${SYNTAX_ERROR}</code></pre>`;
    window.PlantUmlBridge.renderAll(document);
    expect(document.querySelector('.plantuml-diagram-error')).not.toBeNull();
  });

  it('names an unresolvable include instead of showing the welcome diagram', () => {
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, '@startuml\n!include <C4/C4_Context.puml>\n@enduml');
    expect(el.textContent).toContain('C4/C4_Context.puml');
    expect(el.innerHTML).not.toContain('Welcome to PlantUML!');
  });
});

describe('setIncludeStore (criterion 5)', () => {
  it('resolves an include from the seeded store', () => {
    window.PlantUmlBridge.setIncludeStore({ 'shared.puml': 'A -> B : seeded' });
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, '@startuml\n!include shared.puml\n@enduml');
    expect(el.textContent).toContain('seeded');
  });

  it('resolves the bracketed stdlib form — the CSP fallback path (D3)', () => {
    window.PlantUmlBridge.setIncludeStore({ '<awslib14/x.puml>': 'A -> B : from zip' });
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, '@startuml\n!include <awslib14/x.puml>\n@enduml');
    expect(el.textContent).toContain('from zip');
  });

  it('applies to renderAll too', () => {
    window.PlantUmlBridge.setIncludeStore({ 'shared.puml': 'A -> B : seeded' });
    document.body.innerHTML =
      '<pre><code class="language-plantuml">@startuml\n!include shared.puml\n@enduml</code></pre>';
    window.PlantUmlBridge.renderAll(document);
    expect(document.body.textContent).toContain('seeded');
  });

  it('a later call replaces the earlier store', () => {
    window.PlantUmlBridge.setIncludeStore({ 'a.puml': 'A -> B : first' });
    window.PlantUmlBridge.setIncludeStore({ 'b.puml': 'A -> B : second' });
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, '@startuml\n!include a.puml\n@enduml');
    expect(el.textContent).toContain('not present in the supplied includeStore');
  });

  it('a per-call store overrides the seeded one', () => {
    window.PlantUmlBridge.setIncludeStore({ 'a.puml': 'A -> B : seeded' });
    const el = document.createElement('div');
    window.PlantUmlBridge.renderInto(el, '@startuml\n!include a.puml\n@enduml', {
      includeStore: { 'a.puml': 'A -> B : per-call' },
    });
    expect(el.textContent).toContain('per-call');
  });
});

describe('a pre-seeded include store', () => {
  it('is picked up from the global an earlier script defined', () => {
    // Reload the bridge the way a page would, with the global already set —
    // this is the Markdown preview's only channel, since nothing there can
    // call setIncludeStore after the scripts are injected.
    window.PlantUmlIncludeStore = { '<tupadr3/x.puml>': 'A -> B : pre-seeded' };
    try {
      loadScript('bridge.js');
      window.PlantUmlBridge.stop();
      const el = document.createElement('div');
      window.PlantUmlBridge.renderInto(el, '@startuml\n!include <tupadr3/x.puml>\n@enduml');
      expect(el.textContent).toContain('pre-seeded');
    } finally {
      delete window.PlantUmlIncludeStore;
      loadScript('bridge.js');
      window.PlantUmlBridge.stop();
    }
  });
});

describe('the driver', () => {
  const FENCE = '<pre><code class="language-plantuml">A -&gt; B</code></pre>';

  /** Longer than the bridge's 50 ms coalescing delay. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

  afterEach(() => {
    window.PlantUmlBridge.stop();
  });

  it('renders fences already present when it starts', () => {
    document.body.innerHTML = FENCE;
    window.PlantUmlBridge.start();
    // Synchronous: the first scan is not deferred, so a preview that arrives
    // fully formed shows diagrams on its first paint rather than after a blink.
    expect(document.querySelector('svg')).not.toBeNull();
  });

  it('renders fences that appear after it starts — the preview-refresh case', async () => {
    window.PlantUmlBridge.start();
    document.body.innerHTML = FENCE;
    expect(document.querySelector('svg')).toBeNull();
    await settle();
    expect(document.querySelector('pre')).toBeNull();
    expect(document.querySelector('svg')).not.toBeNull();
  });

  it('re-renders on a second change, leaving no stale diagram', async () => {
    window.PlantUmlBridge.start();
    document.body.innerHTML = FENCE;
    await settle();
    document.body.innerHTML =
      '<pre><code class="language-plantuml">Charlie -&gt; Dana</code></pre>';
    await settle();
    expect(document.querySelectorAll('svg')).toHaveLength(1);
    expect(document.body.textContent).toContain('Charlie');
  });

  it('settles instead of looping on its own output', async () => {
    window.PlantUmlBridge.start();
    document.body.innerHTML = FENCE;
    await settle();
    const first = document.body.innerHTML;
    await settle();
    // Its own rendering is a mutation too; an unstable driver would keep
    // rewriting the body forever.
    expect(document.body.innerHTML).toBe(first);
  });

  it('stops when told to', async () => {
    window.PlantUmlBridge.start();
    window.PlantUmlBridge.stop();
    document.body.innerHTML = FENCE;
    await settle();
    expect(document.querySelector('pre')).not.toBeNull();
    expect(document.querySelector('svg')).toBeNull();
  });

  it('passes its options through to every fence it renders', () => {
    document.body.innerHTML = FENCE;
    window.PlantUmlBridge.start({ wrapperClass: 'from-driver' });
    expect(document.querySelector('.from-driver')).not.toBeNull();
  });
});
