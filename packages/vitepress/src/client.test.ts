/**
 * @vitest-environment jsdom
 *
 * The client entry only re-exports the custom element, but the re-export is
 * exactly what breaks silently when core's element entry moves — so it gets a
 * test rather than an assumption.
 */
import { describe, expect, it } from 'vitest';
import { definePlantUmlDiagram, PlantUmlDiagramElement } from './client.js';

describe('client entry', () => {
  it('re-exports the element class and its registrar', () => {
    expect(typeof definePlantUmlDiagram).toBe('function');
    expect(typeof PlantUmlDiagramElement).toBe('function');
  });

  it('registers a working custom element', () => {
    definePlantUmlDiagram();
    expect(customElements.get('plantuml-diagram')).toBe(PlantUmlDiagramElement);

    const el = document.createElement('plantuml-diagram');
    el.setAttribute('source', '@startuml\nA -> B\n@enduml');
    document.body.append(el);
    expect(el.shadowRoot?.querySelector('svg')).not.toBeNull();
  });

  it('is safe to call twice', () => {
    expect(() => definePlantUmlDiagram()).not.toThrow();
  });
});
