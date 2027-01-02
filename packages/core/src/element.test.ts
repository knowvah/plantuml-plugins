/**
 * @vitest-environment jsdom
 *
 * Tests for `<plantuml-diagram>`. Everything renders into a shadow root, so
 * every assertion reaches through `shadowRoot` rather than `innerHTML`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlantUmlDiagramElement, definePlantUmlDiagram, loadElk } from './element.js';

definePlantUmlDiagram();

const GOOD = '@startuml\nA -> B\n@enduml';

/** Mount an element with the given attributes and return it. */
function mount(attrs: Record<string, string>): PlantUmlDiagramElement {
  const el = document.createElement('plantuml-diagram') as PlantUmlDiagramElement;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  return el;
}

function shadowHtml(el: Element): string {
  return el.shadowRoot?.innerHTML ?? '';
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('registration', () => {
  it('defines the tag', () => {
    expect(customElements.get('plantuml-diagram')).toBe(PlantUmlDiagramElement);
  });

  it('is a no-op when called twice — a second bundle must not throw', () => {
    expect(() => definePlantUmlDiagram()).not.toThrow();
    expect(customElements.get('plantuml-diagram')).toBe(PlantUmlDiagramElement);
  });

  it('observes every attribute it reads', () => {
    expect(PlantUmlDiagramElement.observedAttributes).toEqual([
      'source',
      'src',
      'theme',
      'wrapper-class',
    ]);
  });
});

describe('the ELK layout', () => {
  const ELK = '@startuml\n!pragma layout elk\n[a] --> [b]\n@enduml';

  afterEach(() => {
    PlantUmlDiagramElement.elk = undefined;
  });

  it('shows a panel without ELK', () => {
    expect(shadowHtml(mount({ source: ELK }))).toContain('ELK layout, which is not loaded');
  });

  it('draws with the ELK given at registration, also if the tag exists already', async () => {
    definePlantUmlDiagram('plantuml-diagram', { elk: await loadElk() });
    expect(mount({ source: ELK }).shadowRoot?.querySelector('svg')).not.toBeNull();
  });

  it('keeps the ELK it has when registered again without', async () => {
    definePlantUmlDiagram('plantuml-diagram', { elk: await loadElk() });
    definePlantUmlDiagram();
    expect(mount({ source: ELK }).shadowRoot?.querySelector('svg')).not.toBeNull();
  });
});

describe('rendering from source (criterion 1)', () => {
  it('puts an svg in the shadow root on connect', () => {
    const el = mount({ source: GOOD });
    expect(el.shadowRoot).not.toBeNull();
    expect(el.shadowRoot?.querySelector('svg')).not.toBeNull();
  });

  it('does not leak the svg into the light DOM', () => {
    const el = mount({ source: GOOD });
    expect(el.innerHTML).toBe('');
  });

  it('auto-wraps bare source', () => {
    const el = mount({ source: 'A -> B' });
    expect(shadowHtml(el)).not.toContain('Welcome to PlantUML!');
    expect(el.shadowRoot?.querySelector('svg')).not.toBeNull();
  });

  it('renders an error panel for a syntax error', () => {
    const el = mount({ source: '@startuml\nclazz Foo {\n@enduml' });
    expect(shadowHtml(el)).toContain('plantuml-diagram-error');
    expect(el.shadowRoot?.querySelector('svg')).toBeNull();
  });

  it('renders nothing when neither source nor src is set', () => {
    expect(shadowHtml(mount({}))).toBe('');
  });
});

describe('re-rendering on attribute change (criterion 2)', () => {
  it('re-renders when source changes', () => {
    const el = mount({ source: GOOD });
    const before = shadowHtml(el);
    el.setAttribute('source', '@startuml\nCharlie -> Dana\n@enduml');
    const after = shadowHtml(el);
    expect(after).not.toBe(before);
    expect(after).toContain('Charlie');
    expect(after).not.toContain('>A<');
  });

  it('re-renders when theme changes', () => {
    const el = mount({ source: GOOD });
    const before = shadowHtml(el);
    el.setAttribute('theme', 'dark');
    expect(shadowHtml(el)).not.toBe(before);
  });

  it('re-renders when wrapper-class changes', () => {
    const el = mount({ source: '@startuml\nclazz Foo {\n@enduml' });
    el.setAttribute('wrapper-class', 'custom');
    expect(shadowHtml(el)).toContain('custom-error');
  });

  it('reuses one shadow root across renders', () => {
    const el = mount({ source: GOOD });
    const root = el.shadowRoot;
    el.setAttribute('source', '@startuml\nC -> D\n@enduml');
    expect(el.shadowRoot).toBe(root);
  });

  it('ignores attribute changes while disconnected', () => {
    const el = mount({ source: GOOD });
    el.remove();
    el.setAttribute('source', '@startuml\nZed -> Yara\n@enduml');
    expect(shadowHtml(el)).not.toContain('Zed');
  });

  it('ignores an unknown theme rather than passing it to the engine', () => {
    expect(() => mount({ source: GOOD, theme: 'neon' })).not.toThrow();
  });
});

describe('rendering from src', () => {
  it('fetches the source and renders it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, text: async () => GOOD }),
    );
    const el = mount({ src: '/diagram.puml' });
    await vi.waitFor(() => expect(el.shadowRoot?.querySelector('svg')).not.toBeNull());
  });

  it('renders an error panel naming the url on a failed fetch', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found' }),
    );
    const el = mount({ src: '/missing.puml' });
    await vi.waitFor(() => {
      expect(shadowHtml(el)).toContain('could not fetch /missing.puml');
      expect(shadowHtml(el)).toContain('404');
    });
  });

  it('renders an error panel when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const el = mount({ src: '/diagram.puml' });
    await vi.waitFor(() => expect(shadowHtml(el)).toContain('offline'));
  });

  it('prefers source over src when both are set', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    mount({ source: GOOD, src: '/diagram.puml' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does not let a slow fetch overwrite a newer render', async () => {
    let resolveFetch: (v: unknown) => void = () => {};
    const pending = new Promise((r) => {
      resolveFetch = r;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(pending));

    const el = mount({ src: '/slow.puml' });
    el.setAttribute('source', '@startuml\nNewer -> Render\n@enduml');
    resolveFetch({ ok: true, text: async () => '@startuml\nStale -> Result\n@enduml' });
    await new Promise((r) => setTimeout(r, 0));

    expect(shadowHtml(el)).toContain('Newer');
    expect(shadowHtml(el)).not.toContain('Stale');
  });
});
