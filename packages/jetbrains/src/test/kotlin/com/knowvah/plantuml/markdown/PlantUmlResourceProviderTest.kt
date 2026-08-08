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

    // The bundle defines window.PlantUmlCore; bridge.js throws without it.
    @Test
    fun `injects the bundle before the bridge`() {
        assertEquals(
            listOf("plantuml-bundle.js", "bridge.js"),
            PlantUmlResourceProvider.SCRIPTS,
        )
    }

    @Test
    fun `script and style names are all providable`() {
        (PlantUmlResourceProvider.SCRIPTS + PlantUmlResourceProvider.STYLES)
            .forEach { assertTrue(it, provider.canProvide(it)) }
    }
}
