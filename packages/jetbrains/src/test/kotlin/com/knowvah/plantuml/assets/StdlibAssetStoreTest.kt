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
