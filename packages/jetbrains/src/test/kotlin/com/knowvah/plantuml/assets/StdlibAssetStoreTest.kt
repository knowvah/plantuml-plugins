package com.knowvah.plantuml.assets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Runs against the committed `stdlib-assets.zip` on the test classpath — the
 * archive the plugin actually ships, not a fixture.
 */
class StdlibAssetStoreTest {

    // --- criterion 2: an AWS include resolves --------------------------------

    @Test
    fun `resolves an awslib14 path in the bracketed form a diagram writes`() {
        val source = StdlibAssetStore.resolve("<awslib14/Groups/AWSCloud>")
        assertNotNull("awslib14/Groups/AWSCloud should be in the archive", source)
        assertTrue(source!!.isNotEmpty())
    }

    @Test
    fun `the bracketed, bare and suffixed forms all reach the same asset`() {
        val bracketed = StdlibAssetStore.resolve("<awslib14/AWSCommon>")
        assertEquals(bracketed, StdlibAssetStore.resolve("awslib14/AWSCommon"))
        assertEquals(bracketed, StdlibAssetStore.resolve("<awslib14/AWSCommon.puml>"))
        assertNotNull(bracketed)
    }

    // --- criterion 3: Azure, the reason this task exists ----------------------

    @Test
    fun `resolves an azure sprite from tupadr3`() {
        val source = StdlibAssetStore.resolve("<tupadr3/devicons2/azure>")
        assertNotNull("the azure sprite is why the tupadr3 tree is vendored", source)
        assertTrue(source!!.contains("sprite", ignoreCase = true))
    }

    @Test
    fun `resolves the tupadr3 common header those sprites include`() {
        assertNotNull(StdlibAssetStore.resolve("<tupadr3/common>"))
    }

    // --- criterion 4: unknown paths return null, never throw ------------------

    @Test
    fun `an unknown path resolves to null`() {
        assertNull(StdlibAssetStore.resolve("<awslib14/NoSuchThing/Nope>"))
    }

    @Test
    fun `paths that could not name an entry resolve to null`() {
        assertNull(StdlibAssetStore.resolve(""))
        assertNull(StdlibAssetStore.resolve("<>"))
        assertNull(StdlibAssetStore.resolve("   "))
    }

    @Test
    fun `a traversal path is refused rather than reaching outside the archive`() {
        assertNull(StdlibAssetStore.resolve("<../../etc/passwd>"))
        assertNull(StdlibAssetStore.entryName("awslib14/../../secret"))
    }

    // --- normalization -------------------------------------------------------

    @Test
    fun `entry names get the puml suffix exactly once`() {
        assertEquals("awslib14/AWSCommon.puml", StdlibAssetStore.entryName("<awslib14/AWSCommon>"))
        assertEquals("awslib14/AWSCommon.puml", StdlibAssetStore.entryName("awslib14/AWSCommon.puml"))
    }

    @Test
    fun `leading slashes and surrounding space are ignored`() {
        assertEquals("tupadr3/common.puml", StdlibAssetStore.entryName("  </tupadr3/common>  "))
    }

    // --- seeding a page from a source (D3) -----------------------------------

    @Test
    fun `store for a source carries the include keyed as the source wrote it`() {
        val store = StdlibAssetStore.storeFor(
            "@startuml\n!include <awslib14/AWSCommon>\nA -> B\n@enduml",
        )
        assertEquals(setOf("<awslib14/AWSCommon>"), store.keys)
        assertTrue(store.values.first().isNotEmpty())
    }

    @Test
    fun `an azure diagram gets both the sprite and the header it includes`() {
        val store = StdlibAssetStore.storeFor(
            "@startuml\n!include <tupadr3/common>\n!include <tupadr3/devicons2/azure>\n@enduml",
        )
        assertEquals(2, store.size)
    }

    @Test
    fun `includes this store does not own are left out, not blanked`() {
        val store = StdlibAssetStore.storeFor("!include shared.puml\n!include <awslib14/AWSCommon>")
        assertEquals(setOf("<awslib14/AWSCommon>"), store.keys)
    }

    @Test
    fun `a repeated include is resolved once`() {
        val source = "!include <tupadr3/common>\n!include <tupadr3/common>"
        assertEquals(1, StdlibAssetStore.storeFor(source).size)
    }

    @Test
    fun `a source with no includes needs no store`() {
        assertTrue(StdlibAssetStore.storeFor("@startuml\nA -> B\n@enduml").isEmpty())
    }

    @Test
    fun `include is a directive only at the start of a line`() {
        assertEquals(
            listOf("<awslib14/AWSCommon>"),
            StdlibAssetStore.includePathsIn(
                "  !include <awslib14/AWSCommon>\nnote right: run !include <nope> first",
            ),
        )
    }

    @Test
    fun `includesub and includeurl are recognized too`() {
        assertEquals(
            listOf("<tupadr3/common>!body", "https://example.com/x.puml"),
            StdlibAssetStore.includePathsIn(
                "!includesub <tupadr3/common>!body\n!includeurl https://example.com/x.puml",
            ),
        )
    }

    // --- the archive itself ---------------------------------------------------

    @Test
    fun `the archive ships with the plugin`() {
        assertNotNull(
            "stdlib-assets.zip is missing — run: pnpm --filter plantuml-jetbrains run build:assets",
            StdlibAssetStore::class.java.getResourceAsStream(StdlibAssetStore.RESOURCE),
        )
    }

    @Test
    fun `repeated lookups reuse the open archive`() {
        // Not a performance assertion — it checks that the second call does not
        // re-extract or fail after the first has consumed the resource stream.
        val first = StdlibAssetStore.resolve("<awslib14/AWSCommon>")
        val second = StdlibAssetStore.resolve("<awslib14/AWSCommon>")
        assertEquals(first, second)
        assertNotNull(first)
    }
}
