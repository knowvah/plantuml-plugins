/**
 * `<plantuml-diagram>` — a framework-neutral custom element that renders
 * PlantUML source to SVG in the browser. Works in plain HTML and inside
 * Angular, Svelte, Solid, Vue or React with no dedicated package. This is the
 * `@knowvah/plantuml-core/element` entry point. No Node built-ins.
 *
 * Attributes:
 * - `source` — PlantUML source (auto-wrapped in `@startuml`/`@enduml` if bare)
 * - `src` — fetch the source from this URL instead; `source` wins if both are set
 * - `theme` — `default` (the default) | `dark` | `sketchy` | `monochrome`
 * - `wrapper-class` — CSS class prefix for the error panel (default
 *   `plantuml-diagram`)
 *
 * Rendering goes into a shadow root, so page styles cannot reach into the SVG
 * and the SVG's own ids cannot collide with the host page's.
 *
 * ```js
 * import { definePlantUmlDiagram } from '@knowvah/plantuml-core/element';
 * definePlantUmlDiagram();
 * ```
 *
 * For diagrams with `!pragma layout elk`, pass `{ elk: await loadElk() }` as
 * the second argument.
 */
import { renderDiagram, type BrowserRenderOptions, type ElkBackend } from './browser.js';
import { DEFAULT_WRAPPER_CLASS, errorPanelHtml, type ThemeName } from './shared.js';

export { loadElk, type ElkBackend } from './browser.js';

const THEMES: readonly string[] = ['default', 'dark', 'sketchy', 'monochrome'];

export class PlantUmlDiagramElement extends HTMLElement {
  static readonly observedAttributes = ['source', 'src', 'theme', 'wrapper-class'];

  /** Used by every element of this class. Set by {@link definePlantUmlDiagram}. */
  static elk?: ElkBackend;

  /** Guards against a slow `src` fetch overwriting a newer render. */
  #renderToken = 0;

  connectedCallback(): void {
    this.#render();
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.#render();
  }

  get #root(): ShadowRoot {
    return this.shadowRoot ?? this.attachShadow({ mode: 'open' });
  }

  get #options(): BrowserRenderOptions {
    const theme = this.getAttribute('theme');
    return {
      wrapperClass: this.getAttribute('wrapper-class') ?? DEFAULT_WRAPPER_CLASS,
      elk: PlantUmlDiagramElement.elk,
      ...(theme !== null && THEMES.includes(theme)
        ? { theme: theme as ThemeName }
        : {}),
    };
  }

  #render(): void {
    const token = ++this.#renderToken;
    const source = this.getAttribute('source');
    if (source !== null) {
      this.#root.innerHTML = renderDiagram(source, this.#options);
      return;
    }
    const src = this.getAttribute('src');
    if (src === null) {
      this.#root.innerHTML = '';
      return;
    }
    void this.#renderFromUrl(src, token);
  }

  async #renderFromUrl(src: string, token: number): Promise<void> {
    const cls = this.#options.wrapperClass ?? DEFAULT_WRAPPER_CLASS;
    let html: string;
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      html = renderDiagram(await res.text(), this.#options);
    } catch (e: unknown) {
      const detail = String((e as Error)?.message ?? e);
      html = errorPanelHtml(`could not fetch ${src}: ${detail}`, '', cls);
    }
    // A second render may have started while the fetch was in flight.
    if (token === this.#renderToken) this.#root.innerHTML = html;
  }
}

/**
 * Register `<plantuml-diagram>` (or a custom tag). A no-op where
 * `customElements` is unavailable or the tag is already defined, so it is safe
 * to call from more than one bundle on the same page.
 *
 * `elk` is the result of `await loadElk()`. It applies to what is drawn after
 * this call, also when the tag is already defined.
 */
export function definePlantUmlDiagram(
  tag = 'plantuml-diagram',
  { elk }: { elk?: ElkBackend } = {},
): void {
  if (elk !== undefined) PlantUmlDiagramElement.elk = elk;
  if (typeof customElements !== 'undefined' && !customElements.get(tag)) {
    customElements.define(tag, PlantUmlDiagramElement);
  }
}
