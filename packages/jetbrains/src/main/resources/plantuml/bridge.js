// SPDX-License-Identifier: MIT
/**
 * PlantUmlBridge — the JS half of the JetBrains plugin, driving the renderer
 * inside JCEF.
 *
 * ONE bridge serves BOTH surfaces (D6): the Markdown preview, which hands it a
 * document full of fences to find, and the `.puml` split editor, which hands it
 * one element and one source. Nothing here may assume Markdown-specific DOM —
 * `renderAll` scans for a CSS selector, and `renderInto` does not scan at all.
 *
 * Loaded after plantuml-bundle.js, which defines `window.PlantUmlCore`.
 *
 * The Kotlin side depends on these names. Renaming any of them is a
 * cross-language breaking change:
 *   window.PlantUmlBridge.renderAll(root, opts)
 *   window.PlantUmlBridge.renderInto(el, source, opts)
 *   window.PlantUmlBridge.setIncludeStore(store)
 */
(function () {
  'use strict';

  /** Fence classes markdown renderers emit for our three accepted languages. */
  var FENCE_SELECTOR = [
    'pre > code.language-plantuml',
    'pre > code.language-puml',
    'pre > code.language-uml',
  ].join(', ');

  /**
   * Pre-resolved includes, seeded from Kotlin.
   *
   * Sync rendering cannot fetch, so this is the only channel through which
   * `!include` resolves in JCEF. It is also the CSP fallback (D3): rather than
   * have this script fetch stdlib assets — which the preview's content policy
   * may block outright — Kotlin can resolve them from the vendored zip and push
   * the results in here before rendering.
   */
  var includeStore = {};

  function core() {
    if (!window.PlantUmlCore || !window.PlantUmlCore.renderDiagram) {
      throw new Error('plantuml-bundle.js must load before bridge.js');
    }
    return window.PlantUmlCore;
  }

  /** Merge caller options with the seeded include store. */
  function optionsWith(opts) {
    var merged = { includeStore: includeStore };
    if (opts) {
      if (opts.theme) merged.theme = opts.theme;
      if (opts.wrapperClass) merged.wrapperClass = opts.wrapperClass;
      // An explicit per-call store wins over the seeded one.
      if (opts.includeStore) merged.includeStore = opts.includeStore;
    }
    return merged;
  }

  /**
   * Render `source` into `el`, replacing its contents. Never throws: the
   * renderer returns error-panel markup for a bad diagram, and that markup is
   * what gets inserted (D2).
   */
  function renderInto(el, source, opts) {
    if (!el) return;
    el.innerHTML = core().renderDiagram(source, optionsWith(opts));
  }

  /**
   * Find every PlantUML fence under `root` and replace it with its rendered
   * output. The `<pre>` is replaced, not the `<code>`, so the result is not
   * left wrapped in preformatted styling.
   */
  function renderAll(root, opts) {
    var scope = root || document;
    var nodes = scope.querySelectorAll(FENCE_SELECTOR);
    for (var i = 0; i < nodes.length; i++) {
      var code = nodes[i];
      var pre = code.parentNode;
      if (!pre) continue;
      var host = document.createElement('div');
      host.className = (opts && opts.wrapperClass) || 'plantuml-diagram';
      // textContent, not innerHTML: the fence body is the author's source and
      // has already been HTML-escaped by the markdown renderer.
      renderInto(host, code.textContent || '', opts);
      pre.parentNode.replaceChild(host, pre);
    }
  }

  /** Seed pre-resolved includes. Replaces any previously seeded store. */
  function setIncludeStore(store) {
    includeStore = store || {};
  }

  window.PlantUmlBridge = {
    renderAll: renderAll,
    renderInto: renderInto,
    setIncludeStore: setIncludeStore,
  };
})();
