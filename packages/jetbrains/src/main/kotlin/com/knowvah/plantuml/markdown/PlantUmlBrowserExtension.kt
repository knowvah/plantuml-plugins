package com.knowvah.plantuml.markdown

import com.intellij.openapi.Disposable
import org.intellij.plugins.markdown.extensions.MarkdownBrowserPreviewExtension
import org.intellij.plugins.markdown.ui.preview.MarkdownHtmlPanel

/**
 * STUB (T14). Supplies no scripts or styles yet, so the Markdown preview is
 * unchanged — but the extension point resolves, which is what this batch is
 * proving. T14 replaces the body: it serves plantuml-bundle.js, bridge.js and
 * plantuml.css into the preview and drives PlantUmlBridge.renderAll (D5).
 *
 * The interface lives in `…markdown.extensions`, not `…markdown.ui.preview`
 * where MarkdownHtmlPanel lives — the two are one package apart, and the
 * bundled plugin's own plugin.xml is the authority on which
 * (`org.intellij.markdown.browserPreviewExtensionProvider`'s declared
 * interface).
 */
class PlantUmlBrowserExtension(
    private val panel: MarkdownHtmlPanel,
) : MarkdownBrowserPreviewExtension, Disposable {

    override val scripts: List<String> get() = emptyList()

    override val styles: List<String> get() = emptyList()

    override fun dispose() = Unit

    class Provider : MarkdownBrowserPreviewExtension.Provider {
        override fun createBrowserExtension(panel: MarkdownHtmlPanel): MarkdownBrowserPreviewExtension =
            PlantUmlBrowserExtension(panel)
    }
}
