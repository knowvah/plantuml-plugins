/**
 * @vitest-environment jsdom
 *
 * Tests mount the component with react-dom/client and assert on the resulting
 * DOM. Structure only, never geometry (D1).
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlantUmlDiagram, loadElk } from './index.js';

const GOOD = '@startuml\nA -> B\n@enduml';
const SYNTAX_ERROR = '@startuml\nclazz Foo {\n@enduml';

let container: HTMLDivElement;
let root: Root;

function mount(ui: React.ReactElement): HTMLDivElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(ui));
  return container;
}

function rerender(ui: React.ReactElement): void {
  act(() => root.render(ui));
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
});

describe('the ELK layout', () => {
  const ELK = '@startuml\n!pragma layout elk\n[a] --> [b]\n@enduml';

  it('shows a panel until ELK is passed in, then the diagram', async () => {
    const el = mount(<PlantUmlDiagram source={ELK} />);
    expect(el.textContent).toContain('ELK layout, which is not loaded');
    rerender(<PlantUmlDiagram source={ELK} elk={await loadElk()} />);
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.textContent).not.toContain('ELK layout');
  });
});

describe('rendering (criterion 1)', () => {
  it('puts an svg in the DOM', () => {
    const el = mount(<PlantUmlDiagram source={GOOD} />);
    expect(el.querySelector('svg')).not.toBeNull();
  });

  it('uses the default wrapper class', () => {
    const el = mount(<PlantUmlDiagram source={GOOD} />);
    expect(el.querySelector('.plantuml-diagram')).not.toBeNull();
  });

  it('honors a custom className', () => {
    const el = mount(<PlantUmlDiagram source={GOOD} className="diag" />);
    expect(el.querySelector('.diag')).not.toBeNull();
  });

  it('auto-wraps bare source rather than showing the welcome placeholder', () => {
    const el = mount(<PlantUmlDiagram source="A -> B" />);
    expect(el.innerHTML).not.toContain('Welcome to PlantUML!');
    expect(el.querySelector('svg')).not.toBeNull();
  });

  it('renders a theme', () => {
    const el = mount(<PlantUmlDiagram source={GOOD} theme="dark" />);
    expect(el.querySelector('svg')).not.toBeNull();
  });

  it('resolves includes from includeStore', () => {
    const el = mount(
      <PlantUmlDiagram
        source={'@startuml\n!include shared.puml\n@enduml'}
        includeStore={{ 'shared.puml': 'A -> B : stored' }}
      />,
    );
    expect(el.textContent).toContain('stored');
  });
});

describe('updates (criterion 2)', () => {
  it('re-renders when source changes', () => {
    const el = mount(<PlantUmlDiagram source={GOOD} />);
    const before = el.innerHTML;
    rerender(<PlantUmlDiagram source={'@startuml\nCharlie -> Dana\n@enduml'} />);
    expect(el.innerHTML).not.toBe(before);
    // The error panel echoes the source, so check that this is a diagram.
    expect(el.querySelector('svg')?.textContent).toContain('Charlie');
  });

  it('re-renders when theme changes', () => {
    const el = mount(<PlantUmlDiagram source={GOOD} />);
    const before = el.innerHTML;
    rerender(<PlantUmlDiagram source={GOOD} theme="dark" />);
    expect(el.innerHTML).not.toBe(before);
  });

  it('recovers from an error panel back to a diagram', () => {
    const el = mount(<PlantUmlDiagram source={SYNTAX_ERROR} />);
    expect(el.querySelector('svg')).toBeNull();
    rerender(<PlantUmlDiagram source={GOOD} />);
    expect(el.querySelector('svg')).not.toBeNull();
  });
});

describe('errors (criterion 3)', () => {
  it('renders an error panel and lets no exception escape', () => {
    expect(() => mount(<PlantUmlDiagram source={SYNTAX_ERROR} />)).not.toThrow();
    expect(container.querySelector('.plantuml-diagram-error')).not.toBeNull();
    expect(container.querySelector('svg')).toBeNull();
  });

  it('names an unresolvable include instead of rendering the wrong diagram', () => {
    const el = mount(
      <PlantUmlDiagram source={'@startuml\n!include <C4/C4_Context.puml>\n@enduml'} />,
    );
    expect(el.textContent).toContain('C4/C4_Context.puml');
    expect(el.innerHTML).not.toContain('Welcome to PlantUML!');
  });

  it('scopes the error class to a custom className', () => {
    const el = mount(<PlantUmlDiagram source={SYNTAX_ERROR} className="diag" />);
    expect(el.querySelector('.diag-error')).not.toBeNull();
  });
});

describe('memoization (criterion 4)', () => {
  it('does not recompute when re-rendered with identical props', async () => {
    const mod = await import('@knowvah/plantuml-core/browser');
    const spy = vi.spyOn(mod, 'renderDiagram');

    mount(<PlantUmlDiagram source={GOOD} />);
    expect(spy).toHaveBeenCalledTimes(1);

    rerender(<PlantUmlDiagram source={GOOD} />);
    rerender(<PlantUmlDiagram source={GOOD} />);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('does recompute when source changes', async () => {
    const mod = await import('@knowvah/plantuml-core/browser');
    const spy = vi.spyOn(mod, 'renderDiagram');

    mount(<PlantUmlDiagram source={GOOD} />);
    rerender(<PlantUmlDiagram source={'@startuml\nC -> D\n@enduml'} />);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
