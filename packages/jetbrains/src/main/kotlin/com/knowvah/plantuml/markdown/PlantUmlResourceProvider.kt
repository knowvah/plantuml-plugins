package com.knowvah.plantuml.markdown

import org.intellij.plugins.markdown.ui.preview.ResourceProvider

/**
 * Serves this plugin's three JCEF resources into the Markdown preview.
 *
 * The names must match what `esbuild.config.mjs` emits and what
 * [PlantUmlBrowserExtension] declares, because they also feed the preview's
 * Content Security Policy — a name mismatch shows up as a silently unstyled,
 * unrendered preview rather than as an error.
 */
class PlantUmlResourceProvider : ResourceProvider {

    /**
     * Decline anything not ours. Several extensions share one preview, so
     * claiming or throwing on an unknown name would break the others.
     */
    override fun canProvide(resourceName: String): Boolean = resourceName in RESOURCES

    override fun loadResource(resourceName: String): ResourceProvider.Resource? {
        if (!canProvide(resourceName)) return null
        return ResourceProvider.loadInternalResource(
            PlantUmlResourceProvider::class.java,
            "/plantuml/$resourceName",
        )
    }

    companion object {
        const val BUNDLE = "plantuml-bundle.js"
        const val BRIDGE = "bridge.js"
        const val STYLESHEET = "plantuml.css"

        /**
         * Order matters for [scripts]: plantuml-bundle.js defines
         * `window.PlantUmlCore`, and bridge.js throws without it.
         */
        val SCRIPTS: List<String> = listOf(BUNDLE, BRIDGE)
        val STYLES: List<String> = listOf(STYLESHEET)

        val RESOURCES: Set<String> = setOf(BUNDLE, BRIDGE, STYLESHEET)
    }
}
