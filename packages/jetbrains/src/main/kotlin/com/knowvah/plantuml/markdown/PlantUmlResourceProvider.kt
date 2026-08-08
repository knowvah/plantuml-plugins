package com.knowvah.plantuml.markdown

import org.intellij.plugins.markdown.ui.preview.ResourceProvider

/**
 * Serves this plugin's JCEF resources into the Markdown preview.
 *
 * The names must match what `esbuild.config.mjs` emits and what
 * [PlantUmlBrowserExtension] declares, because they also feed the preview's
 * Content Security Policy — a name mismatch shows up as a silently unstyled,
 * unrendered preview rather than as an error.
 *
 * One of the resources has no file behind it: `plantuml-includes.js` is
 * generated per preview from [includeScript], and carries the stdlib assets the
 * previewed document names (D3).
 */
class PlantUmlResourceProvider(
    private val includeScript: () -> String = { EMPTY_INCLUDE_SCRIPT },
) : ResourceProvider {

    /**
     * Decline anything not ours. Several extensions share one preview, so
     * claiming or throwing on an unknown name would break the others.
     */
    override fun canProvide(resourceName: String): Boolean = resourceName in RESOURCES

    override fun loadResource(resourceName: String): ResourceProvider.Resource? = when (resourceName) {
        INCLUDES -> ResourceProvider.Resource(
            includeScript().toByteArray(Charsets.UTF_8),
            "text/javascript",
        )

        in RESOURCES -> ResourceProvider.loadInternalResource(
            PlantUmlResourceProvider::class.java,
            "/plantuml/$resourceName",
        )

        else -> null
    }

    companion object {
        const val BUNDLE = "plantuml-bundle.js"
        const val INCLUDES = "plantuml-includes.js"
        const val BRIDGE = "bridge.js"
        const val STYLESHEET = "plantuml.css"

        /** The global bridge.js reads at load. */
        const val STORE_GLOBAL = "window.PlantUmlIncludeStore"

        const val EMPTY_INCLUDE_SCRIPT = "$STORE_GLOBAL = {};"

        /**
         * Order matters: plantuml-bundle.js defines `window.PlantUmlCore` and
         * bridge.js throws without it, while the include store has to exist
         * *before* bridge.js runs — the bridge renders on load, and a store
         * seeded afterwards would arrive too late for the first render.
         */
        val SCRIPTS: List<String> = listOf(BUNDLE, INCLUDES, BRIDGE)
        val STYLES: List<String> = listOf(STYLESHEET)

        val RESOURCES: Set<String> = setOf(BUNDLE, INCLUDES, BRIDGE, STYLESHEET)

        /** The seed script for a resolved include store. */
        fun includeScriptFor(store: Map<String, String>): String =
            "$STORE_GLOBAL = ${jsonObject(store)};"

        /**
         * A JSON object literal — valid JS, and safe here without the
         * escaping an *inline* script would need, because this is served as
         * its own file and so has no `</script>` to run into.
         */
        private fun jsonObject(entries: Map<String, String>): String =
            entries.entries.joinToString(",", "{", "}") { (key, value) ->
                "${jsonString(key)}:${jsonString(value)}"
            }

        private fun jsonString(text: String): String {
            val out = StringBuilder("\"")
            for (ch in text) {
                when {
                    ch == '"' -> out.append("\\\"")
                    ch == '\\' -> out.append("\\\\")
                    ch == '\n' -> out.append("\\n")
                    ch == '\r' -> out.append("\\r")
                    ch == '\t' -> out.append("\\t")
                    // Control characters, plus the two separators that are
                    // legal JSON but end a JS string literal.
                    ch < ' ' || ch == '\u2028' || ch == '\u2029' ->
                        out.append("\\u%04x".format(ch.code))

                    else -> out.append(ch)
                }
            }
            return out.append('"').toString()
        }
    }
}
