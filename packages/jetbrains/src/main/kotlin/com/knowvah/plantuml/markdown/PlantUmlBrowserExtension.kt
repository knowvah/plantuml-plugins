package com.knowvah.plantuml.markdown

import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ReadAction
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.knowvah.plantuml.assets.StdlibAssetStore
import org.intellij.plugins.markdown.extensions.MarkdownBrowserPreviewExtension
import org.intellij.plugins.markdown.ui.preview.MarkdownHtmlPanel
import org.intellij.plugins.markdown.ui.preview.ResourceProvider

/**
 * Renders PlantUML fences inside JetBrains' JCEF Markdown preview.
 *
 * The approach mirrors every shipping Mermaid plugin: inject a bundled JS
 * runtime plus a bridge script into the preview browser that is already there,
 * rather than standing up a separate panel.
 *
 * ## Why an obsolete extension point (D5)
 *
 * `MarkdownBrowserPreviewExtension` is `@ApiStatus.Obsolete`. It is used anyway
 * because both alternatives are worse: `fenceGeneratingProvider`'s
 * `generateHtml()` is `@ApiStatus.Internal` and gets flagged by the plugin
 * verifier, and a custom `MarkdownHtmlPanelProvider` would replace the entire
 * preview and conflict with every other plugin extending it. No replacement API
 * has been announced. The extension point is `dynamic="true"` and this is the
 * only class using it, so migrating later is a single-file change.
 *
 * Re-verified against the bundled Markdown plugin on build 262 before adopting:
 * the extension point is still declared, still dynamic, same `Provider`
 * interface.
 */
class PlantUmlBrowserExtension(
    private val panel: MarkdownHtmlPanel,
) : MarkdownBrowserPreviewExtension, Disposable {

    override val priority: MarkdownBrowserPreviewExtension.Priority
        get() = MarkdownBrowserPreviewExtension.Priority.DEFAULT

    /**
     * Injected in order: the bundle defines `window.PlantUmlCore`, the include
     * seed defines the store, then bridge.js reads that store and renders.
     */
    override val scripts: List<String> get() = PlantUmlResourceProvider.SCRIPTS

    override val styles: List<String> get() = PlantUmlResourceProvider.STYLES

    override val resourceProvider: ResourceProvider = PlantUmlResourceProvider(::includeScript)

    /**
     * The stdlib assets this document's fences name, resolved from the
     * vendored archive (D3).
     *
     * This is the pre-resolve path, and for the Markdown preview it is the
     * *only* path: rendering there is synchronous, so it cannot fetch, and
     * nothing on the Kotlin side can call into the page after the scripts are
     * injected. Scanning the whole document rather than each fence costs a
     * regex pass and avoids re-implementing fence parsing.
     *
     * Known limitation: scripts load once per preview, so an `!include` added
     * to a fence afterwards resolves only after the preview is reopened.
     */
    private fun includeScript(): String =
        PlantUmlResourceProvider.includeScriptFor(StdlibAssetStore.storeFor(documentText()))

    private fun documentText(): String {
        val file = panel.virtualFile ?: return ""
        return ReadAction.compute<String, RuntimeException> {
            FileDocumentManager.getInstance().getDocument(file)?.text.orEmpty()
        }
    }

    override fun dispose() = Unit

    class Provider : MarkdownBrowserPreviewExtension.Provider {
        override fun createBrowserExtension(panel: MarkdownHtmlPanel): MarkdownBrowserPreviewExtension =
            PlantUmlBrowserExtension(panel)
    }
}
