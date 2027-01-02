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
 *   window.PlantUmlBridge.start(opts) / .stop()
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
   *
   * A host that cannot call in — the Markdown preview injects script tags and
   * offers no hook afterwards — instead defines `window.PlantUmlIncludeStore`
   * from an earlier script. Reading it here rather than requiring a call is
   * what makes the store available before this file's own first render,
   * whatever order the page ends up loading in.
   */
  var includeStore = window.PlantUmlIncludeStore || {};

  function core() {
    if (!window.PlantUmlCore || !window.PlantUmlCore.renderDiagram) {
      throw new Error('plantuml-bundle.js must load before bridge.js');
    }
    return window.PlantUmlCore;
  }

  /**
   * The ELK layout engine, once a diagram has needed it. It is in the bundle, but
   * starting it takes time that most documents do not need to spend.
   */
  var elk;

  /** The source last rendered into each element. */
  var latestSource = new WeakMap();

  /** Merge caller options with the seeded include store. */
  function optionsWith(opts) {
    var merged = { includeStore: includeStore, elk: elk };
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
   *
   * Anything but an SVG may be a diagram that needs ELK, also through an include,
   * so the first one loads ELK and is rendered again.
   */
  function renderInto(el, source, opts) {
    if (!el) return;
    latestSource.set(el, source);
    var html = core().renderDiagram(source, optionsWith(opts));
    el.innerHTML = html;
    if (elk || html.indexOf('<svg') === 0) return;
    core().loadElk().then(function (loaded) {
      elk = loaded;
      // The editor may have put other text here in the meantime.
      if (latestSource.get(el) !== source) return;
      el.innerHTML = core().renderDiagram(source, optionsWith(opts));
    });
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

  // --- the driver ------------------------------------------------------------
  //
  // The Markdown preview injects this file as a plain <script src>. There is no
  // second injection point and no Kotlin-side hook that runs after the page
  // loads, so if nothing in here calls `renderAll`, nothing ever will and the
  // preview shows fences as code. The `.puml` editor drives `renderInto`
  // directly and simply has no fences for this to find.
  //
  // Re-render on mutation, not once: the preview replaces its content in place
  // on every keystroke, which would otherwise leave the first render as the
  // only one.

  var RESCAN_DELAY_MS = 50;

  var autoOptions = null;
  var observer = null;
  var pendingScan = null;

  function scan() {
    pendingScan = null;
    renderAll(document, autoOptions);
  }

  function scheduleScan() {
    // Coalesce: one preview refresh arrives as many mutation records.
    if (pendingScan !== null) clearTimeout(pendingScan);
    pendingScan = setTimeout(scan, RESCAN_DELAY_MS);
  }

  /**
   * Render every fence now, and again whenever the document changes.
   *
   * This does not loop, though it is worth seeing why: a scan replaces each
   * `<pre>` with a rendered `<div>`, which is itself a mutation, which schedules
   * one more scan — and that one finds no fences left, so it mutates nothing and
   * the cycle stops. Two scans per refresh, not an infinite regress.
   */
  function start(opts) {
    autoOptions = opts || null;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', scan);
    } else {
      scan();
    }
    if (!observer && typeof MutationObserver === 'function') {
      observer = new MutationObserver(scheduleScan);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  /** Stop auto-rendering. Exists for hosts that drive rendering themselves. */
  function stop() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (pendingScan !== null) {
      clearTimeout(pendingScan);
      pendingScan = null;
    }
    document.removeEventListener('DOMContentLoaded', scan);
  }

  window.PlantUmlBridge = {
    renderAll: renderAll,
    renderInto: renderInto,
    setIncludeStore: setIncludeStore,
    start: start,
    stop: stop,
  };

  start();
})();
