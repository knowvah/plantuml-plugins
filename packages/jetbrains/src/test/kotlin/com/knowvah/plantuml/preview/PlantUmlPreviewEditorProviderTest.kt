package com.knowvah.plantuml.preview

import com.intellij.openapi.fileTypes.PlainTextFileType
import com.knowvah.plantuml.lang.PlantUmlFileType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Covers the parts of the `.puml` preview that hold still without an IDE: which
 * files the provider claims, and the page and JS it hands to JCEF.
 *
 * Criteria 1–3 — that a diagram appears, updates on edit, and shows an error
 * panel for bad source — need a running IDE and are verified through
 * `./gradlew runIde`.
 */
class PlantUmlPreviewEditorProviderTest {

    // --- criterion 5: it claims .puml and nothing else ------------------------

    @Test
    fun `accepts the plantuml file type`() {
        assertTrue(PlantUmlPreviewEditorProvider.accepts(PlantUmlFileType))
    }

    @Test
    fun `declines plain text - a md file is not ours`() {
        assertFalse(PlantUmlPreviewEditorProvider.accepts(PlainTextFileType.INSTANCE))
    }

    @Test
    fun `editor type id is the one plugin xml registers against`() {
        assertEquals("plantuml-preview", PlantUmlPreviewEditorProvider.EDITOR_TYPE_ID)
    }

    // --- criterion 4: no JCEF is a message, not a crash -----------------------

    @Test
    fun `the unsupported message says what is wrong and that editing still works`() {
        val message = PlantUmlPreviewPanel.UNSUPPORTED_MESSAGE
        assertTrue(message.contains("JCEF"))
        assertTrue(message.contains("editing is unaffected"))
    }

    // --- the page handed to JCEF ---------------------------------------------

    private fun html(bundle: String = "BUNDLE", bridge: String = "BRIDGE", css: String = "CSS") =
        PlantUmlPreviewPanel.previewHtml(bundle, bridge, css)

    @Test
    fun `page carries the render target, the styles and both scripts`() {
        val page = html()
        assertTrue(page.contains("id=\"${PlantUmlPreviewPanel.ROOT_ID}\""))
        assertTrue(page.contains("<style>CSS</style>"))
        assertTrue(page.contains("<script>BUNDLE</script>"))
        assertTrue(page.contains("<script>BRIDGE</script>"))
    }

    @Test
    fun `bundle is loaded before the bridge that depends on it`() {
        val page = html()
        assertTrue(page.indexOf("BUNDLE") < page.indexOf("BRIDGE"))
    }

    @Test
    fun `page switches the fence driver off - this host renders explicitly`() {
        val page = html()
        assertTrue(page.contains("window.PlantUmlBridge.stop();"))
        assertTrue(page.indexOf("BRIDGE") < page.indexOf("PlantUmlBridge.stop"))
    }

    @Test
    fun `a script containing a closing script tag cannot end its own element`() {
        val page = html(bundle = "var end = '</script>';")
        assertFalse(page.contains("'</script>';"))
        assertTrue(page.contains("<\\/script>"))
    }

    @Test
    fun `every script element opens and closes exactly once`() {
        val page = PlantUmlPreviewPanel.previewHtml(
            bundleJs = "window.PlantUmlCore = {};",
            bridgeJs = "window.PlantUmlBridge = {};",
            css = ".plantuml-diagram { display: block; }",
        )
        assertEquals(3, Regex("<script>").findAll(page).count())
        assertEquals(3, Regex("</script>").findAll(page).count())
    }

    // --- the JS pushed on every render ---------------------------------------

    @Test
    fun `render call targets the root element`() {
        val call = PlantUmlPreviewPanel.renderCall("@startuml\nA -> B\n@enduml")
        assertTrue(call.contains("window.PlantUmlBridge.renderInto("))
        assertTrue(call.contains("getElementById('${PlantUmlPreviewPanel.ROOT_ID}')"))
    }

    @Test
    fun `every render seeds the store first - a sync render cannot fetch`() {
        val call = PlantUmlPreviewPanel.renderCall("@startuml\nA -> B\n@enduml")
        assertTrue(call.startsWith("window.PlantUmlBridge.setIncludeStore({});"))
        assertTrue(call.indexOf("setIncludeStore") < call.indexOf("renderInto"))
    }

    @Test
    fun `a vendored stdlib include is resolved into the seeded store`() {
        val call = PlantUmlPreviewPanel.renderCall("@startuml\n!include <tupadr3/common>\n@enduml")
        assertTrue(call.contains("'\\x3ctupadr3/common>':"))
        assertFalse(call.startsWith("window.PlantUmlBridge.setIncludeStore({});"))
    }

    @Test
    fun `store literal escapes both halves of every entry`() {
        assertEquals("{}", PlantUmlPreviewPanel.includeStoreLiteral(emptyMap()))
        assertEquals(
            "{'a.puml':'it\\'s'}",
            PlantUmlPreviewPanel.includeStoreLiteral(mapOf("a.puml" to "it's")),
        )
    }

    @Test
    fun `source is escaped into a single js literal`() {
        assertEquals("'A -> B'", PlantUmlPreviewPanel.jsStringLiteral("A -> B"))
        assertEquals("'a\\nb'", PlantUmlPreviewPanel.jsStringLiteral("a\nb"))
        assertEquals("'a\\r\\nb'", PlantUmlPreviewPanel.jsStringLiteral("a\r\nb"))
    }

    @Test
    fun `quotes and backslashes cannot break out of the literal`() {
        assertEquals("'it\\'s'", PlantUmlPreviewPanel.jsStringLiteral("it's"))
        assertEquals("'a\\\\b'", PlantUmlPreviewPanel.jsStringLiteral("a\\b"))
        // A note body is user text; it must not be able to close the script.
        assertFalse(PlantUmlPreviewPanel.jsStringLiteral("</script>").contains("</script>"))
    }

    @Test
    fun `unicode line separators are escaped - they end a js literal like a newline`() {
        assertEquals("'a\\u2028b'", PlantUmlPreviewPanel.jsStringLiteral("a\u2028b"))
        assertEquals("'a\\u2029b'", PlantUmlPreviewPanel.jsStringLiteral("a\u2029b"))
    }

    @Test
    fun `an empty document renders an empty literal rather than malformed js`() {
        assertEquals("''", PlantUmlPreviewPanel.jsStringLiteral(""))
    }
}
