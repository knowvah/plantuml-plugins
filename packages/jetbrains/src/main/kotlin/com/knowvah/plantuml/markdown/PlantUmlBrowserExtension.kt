package com.knowvah.plantuml.markdown

import com.intellij.openapi.Disposable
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
     * Injected in order: the bundle defines `window.PlantUmlCore`, then
     * bridge.js defines `window.PlantUmlBridge` on top of it and throws if the
     * bundle is missing.
     */
    override val scripts: List<String> get() = PlantUmlResourceProvider.SCRIPTS

    override val styles: List<String> get() = PlantUmlResourceProvider.STYLES

    override val resourceProvider: ResourceProvider = PlantUmlResourceProvider()

    override fun dispose() = Unit

    class Provider : MarkdownBrowserPreviewExtension.Provider {
        override fun createBrowserExtension(panel: MarkdownHtmlPanel): MarkdownBrowserPreviewExtension =
            PlantUmlBrowserExtension(panel)
    }
}
