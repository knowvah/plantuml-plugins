package com.knowvah.plantuml.preview

import com.intellij.openapi.Disposable
import com.intellij.openapi.util.Disposer
import com.intellij.ui.components.JBLabel
import com.intellij.ui.jcef.JBCefApp
import com.intellij.ui.jcef.JBCefBrowser
import com.knowvah.plantuml.assets.StdlibAssetStore
import com.knowvah.plantuml.markdown.PlantUmlResourceProvider
import org.cef.browser.CefBrowser
import org.cef.browser.CefFrame
import org.cef.handler.CefLoadHandlerAdapter
import javax.swing.JComponent
import javax.swing.SwingConstants

/**
 * The JCEF half of the `.puml` split editor: one browser, one page, one
 * diagram element that gets re-rendered in place.
 *
 * It drives the **same `bridge.js`** as the Markdown preview (D6) — but through
 * `renderInto` rather than the bridge's own fence driver, since there are no
 * fences here, just source. The page therefore calls `PlantUmlBridge.stop()`
 * once the scripts have loaded: leaving the driver running would attach a
 * mutation observer that scans this page forever and never finds anything.
 *
 * The page is loaded once. Re-rendering pushes a new `renderInto` call rather
 * than reloading, because the bundle is ~2 MB and a keystroke should not cost a
 * page load.
 */
class PlantUmlPreviewPanel : Disposable {

    private val browser: JBCefBrowser? = if (JBCefApp.isSupported()) JBCefBrowser() else null

    /** Whether the page has finished loading and can accept `executeJavaScript`. */
    @Volatile
    private var pageLoaded = false

    /** The most recent source, rendered as soon as there is a page to render it into. */
    @Volatile
    private var source: String? = null

    val component: JComponent = browser?.component ?: unsupportedComponent()

    init {
        browser?.let { attach(it) }
    }

    private fun attach(browser: JBCefBrowser) {
        Disposer.register(this, browser)
        browser.jbCefClient.addLoadHandler(
            object : CefLoadHandlerAdapter() {
                override fun onLoadEnd(cef: CefBrowser?, frame: CefFrame?, httpStatusCode: Int) {
                    pageLoaded = true
                    source?.let { push(it) }
                }
            },
            browser.cefBrowser,
        )
        browser.loadHTML(
            previewHtml(
                bundleJs = resource(PlantUmlResourceProvider.BUNDLE),
                bridgeJs = resource(PlantUmlResourceProvider.BRIDGE),
                css = resource(PlantUmlResourceProvider.STYLESHEET),
            ),
        )
    }

    /** Render [text]. Safe before the page has loaded — it renders on load end. */
    fun setSource(text: String) {
        source = text
        if (pageLoaded) push(text)
    }

    private fun push(text: String) {
        val cef = browser?.cefBrowser ?: return
        cef.executeJavaScript(renderCall(text), cef.url.orEmpty(), 0)
    }

    override fun dispose() = Unit

    companion object {
        /** The element every render targets. Referenced from [previewHtml] and [renderCall]. */
        const val ROOT_ID = "plantuml-root"

        const val UNSUPPORTED_MESSAGE =
            "The PlantUML preview needs JCEF, which this IDE runtime does not provide. " +
                "Switch to a JetBrains Runtime with JCEF to see diagrams; editing is unaffected."

        /**
         * Read a plugin resource as text. These files are packaged into the
         * plugin jar, so a miss is a build defect, not a runtime condition.
         */
        private fun resource(name: String): String =
            PlantUmlPreviewPanel::class.java.getResourceAsStream("/plantuml/$name")
                ?.use { it.readBytes().toString(Charsets.UTF_8) }
                ?: error("missing plugin resource: /plantuml/$name")

        /**
         * The preview page. Scripts are inlined rather than linked because the
         * page has no origin to resolve relative URLs against.
         *
         * Order is load-bearing: the bundle defines `window.PlantUmlCore`, and
         * bridge.js throws without it.
         */
        internal fun previewHtml(bundleJs: String, bridgeJs: String, css: String): String =
            """
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8"><style>$css</style></head>
            <body>
            <div id="$ROOT_ID" class="plantuml-diagram"></div>
            <script>${inlineScript(bundleJs)}</script>
            <script>${inlineScript(bridgeJs)}</script>
            <script>window.PlantUmlBridge.stop();</script>
            </body>
            </html>
            """.trimIndent()

        /**
         * The JS for one refresh: seed the includes this source names, then
         * render it.
         *
         * The seed comes first and is unconditional. Rendering is synchronous
         * and cannot fetch, so anything not in the store by this point resolves
         * to nothing — and re-seeding an empty store on a source that dropped
         * its includes is what keeps a previous file's assets from lingering.
         */
        internal fun renderCall(text: String): String =
            "window.PlantUmlBridge.setIncludeStore(${includeStoreLiteral(StdlibAssetStore.storeFor(text))});" +
                "window.PlantUmlBridge.renderInto(" +
                "document.getElementById('$ROOT_ID'), ${jsStringLiteral(text)});"

        /** A JS object literal for a resolved include store. */
        internal fun includeStoreLiteral(store: Map<String, String>): String =
            store.entries.joinToString(
                separator = ",",
                prefix = "{",
                postfix = "}",
            ) { (path, source) -> "${jsStringLiteral(path)}:${jsStringLiteral(source)}" }

        /**
         * Neutralize the one sequence that can end an inline `<script>` early.
         * Neither shipped script contains it; this keeps that from becoming a
         * silent blank preview if one ever does.
         */
        private fun inlineScript(js: String): String =
            js.replace(Regex("</(?=script)", RegexOption.IGNORE_CASE), "<\\\\/")

        /**
         * A single-quoted JS literal for [text]. Diagram source is arbitrary
         * user text on its way into an `executeJavaScript` string, so this is
         * the boundary where it stops being able to mean anything but text.
         */
        internal fun jsStringLiteral(text: String): String {
            val out = StringBuilder("'")
            for (ch in text) {
                when (ch) {
                    '\\' -> out.append("\\\\")
                    '\'' -> out.append("\\'")
                    '\n' -> out.append("\\n")
                    '\r' -> out.append("\\r")
                    // Not string terminators, but JS line terminators — an
                    // unescaped one breaks the literal exactly like a newline.
                    '\u2028' -> out.append("\\u2028")
                    '\u2029' -> out.append("\\u2029")
                    '<' -> out.append("\\x3c")
                    else -> out.append(ch)
                }
            }
            return out.append("'").toString()
        }
    }

    private fun unsupportedComponent(): JComponent =
        JBLabel(UNSUPPORTED_MESSAGE, SwingConstants.CENTER)
}
