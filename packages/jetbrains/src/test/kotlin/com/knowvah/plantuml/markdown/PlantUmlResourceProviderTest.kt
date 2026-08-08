package com.knowvah.plantuml.markdown

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlantUmlResourceProviderTest {

    private val provider = PlantUmlResourceProvider()

    @Test
    fun `provides its three resources`() {
        listOf("plantuml-bundle.js", "bridge.js", "plantuml.css")
            .forEach { assertTrue(it, provider.canProvide(it)) }
    }

    // Criterion 5: several extensions share one preview, so an unknown name must
    // be declined quietly rather than claimed or thrown on.
    @Test
    fun `declines names it does not own`() {
        listOf("mermaid.js", "", "plantuml.js", "../plugin.xml", "bridge.js.map")
            .forEach { assertFalse(it, provider.canProvide(it)) }
    }

    @Test
    fun `returns null rather than throwing for an unowned name`() {
        assertNull(provider.loadResource("not-ours.js"))
    }

    @Test
    fun `actually loads each resource off the classpath`() {
        PlantUmlResourceProvider.RESOURCES.forEach {
            assertNotNull("resource missing from the jar: $it", provider.loadResource(it))
        }
    }

    // The bundle defines window.PlantUmlCore; bridge.js throws without it. The
    // include seed has to precede the bridge too — the bridge renders on load,
    // and a store seeded after that arrives too late for the first render.
    @Test
    fun `injects the bundle and the include seed before the bridge`() {
        assertEquals(
            listOf("plantuml-bundle.js", "plantuml-includes.js", "bridge.js"),
            PlantUmlResourceProvider.SCRIPTS,
        )
    }

    @Test
    fun `script and style names are all providable`() {
        (PlantUmlResourceProvider.SCRIPTS + PlantUmlResourceProvider.STYLES)
            .forEach { assertTrue(it, provider.canProvide(it)) }
    }

    // --- the generated include seed (D3) --------------------------------------

    private fun text(resource: String, provider: PlantUmlResourceProvider) =
        provider.loadResource(resource)!!.content.toString(Charsets.UTF_8)

    @Test
    fun `the include script is generated, not read from the jar`() {
        val seeded = PlantUmlResourceProvider { "window.PlantUmlIncludeStore = {\"a\":\"b\"};" }
        assertEquals(
            "window.PlantUmlIncludeStore = {\"a\":\"b\"};",
            text(PlantUmlResourceProvider.INCLUDES, seeded),
        )
        assertEquals("text/javascript", seeded.loadResource(PlantUmlResourceProvider.INCLUDES)!!.type)
    }

    @Test
    fun `a provider with no source still serves a valid empty store`() {
        assertEquals(
            "window.PlantUmlIncludeStore = {};",
            text(PlantUmlResourceProvider.INCLUDES, provider),
        )
    }

    @Test
    fun `the seed assigns the global the bridge reads`() {
        val script = PlantUmlResourceProvider.includeScriptFor(mapOf("<a/b>" to "A -> B"))
        assertTrue(script.startsWith("window.PlantUmlIncludeStore = {"))
        assertTrue(script.endsWith("};"))
        assertTrue(script.contains("\"<a/b>\":\"A -> B\""))
    }

    @Test
    fun `asset text cannot break out of the seed`() {
        val script = PlantUmlResourceProvider.includeScriptFor(
            mapOf("<a>" to "sprite \"x\"\nline\ttab\\end"),
        )
        assertTrue(script.contains("\\\"x\\\""))
        assertTrue(script.contains("\\n"))
        assertTrue(script.contains("\\t"))
        assertTrue(script.contains("\\\\end"))
    }

    @Test
    fun `js line separators inside an asset are escaped`() {
        val script = PlantUmlResourceProvider.includeScriptFor(mapOf("<a>" to "x\u2028y\u2029z"))
        assertTrue(script.contains("\\u2028"))
        assertTrue(script.contains("\\u2029"))
    }
}
