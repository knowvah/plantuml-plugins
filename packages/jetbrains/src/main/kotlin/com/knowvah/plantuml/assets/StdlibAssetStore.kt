package com.knowvah.plantuml.assets

import com.intellij.openapi.diagnostic.Logger
import java.io.IOException
import java.nio.file.Files
import java.util.zip.ZipFile

/**
 * The vendored AWS and tupadr3 stdlib assets (D3), resolved by include path.
 *
 * Those two bundles are remote-only upstream and there is no CDN to fetch them
 * from, so the plugin ships their `.puml` sources as one zip and reads entries
 * out of it on demand. Diagrams using `<awslib14/…>` or `<tupadr3/…>` — Azure
 * sprites among them — render with no network.
 *
 * Entries are read **lazily, by name**. The archive holds 7,740 files and
 * ~37 MB of source; inflating it eagerly would put that in every IDE process to
 * serve the handful of icons a diagram actually names.
 */
object StdlibAssetStore {

    private val log = Logger.getInstance(StdlibAssetStore::class.java)

    const val RESOURCE = "/plantuml/stdlib-assets.zip"

    /**
     * The archive, opened once.
     *
     * `ZipFile` needs a file on disk and the archive lives inside the plugin
     * jar, so it is copied out once on first use. That buys random access to
     * 7,740 entries for one 10 MB copy — the alternative, scanning a
     * `ZipInputStream` per lookup, inflates everything ahead of the entry every
     * single time.
     */
    private val archive: ZipFile? by lazy { open() }

    /**
     * The `.puml` source for an include path, or `null` if this store has no
     * such asset.
     *
     * Accepts the forms a PlantUML source actually writes:
     * `<awslib14/Groups/AWSCloud>`, with or without the angle brackets, with or
     * without the `.puml` suffix.
     */
    fun resolve(includePath: String): String? {
        val name = entryName(includePath) ?: return null
        val zip = archive ?: return null
        return try {
            val entry = zip.getEntry(name) ?: return null
            zip.getInputStream(entry).use { it.readBytes().toString(Charsets.UTF_8) }
        } catch (e: IOException) {
            // A read failure on a file we shipped ourselves is a packaging
            // defect. It must not take the render down with it, so it is logged
            // and reported as "no such asset", which the renderer already knows
            // how to show (D2).
            log.warn("could not read stdlib asset '$name'", e)
            null
        }
    }

    /**
     * Normalize an include path to a zip entry name, or `null` if it could
     * never name an entry.
     */
    internal fun entryName(includePath: String): String? {
        val trimmed = includePath.trim().removeSurrounding("<", ">").trim().trimStart('/')
        if (trimmed.isEmpty() || trimmed.contains("..")) return null
        return if (trimmed.endsWith(".puml")) trimmed else "$trimmed.puml"
    }

    private fun open(): ZipFile? {
        val stream = StdlibAssetStore::class.java.getResourceAsStream(RESOURCE)
        if (stream == null) {
            log.warn("$RESOURCE is missing from the plugin — AWS and tupadr3 includes will not resolve")
            return null
        }
        return try {
            val copy = Files.createTempFile("plantuml-stdlib-assets", ".zip")
            copy.toFile().deleteOnExit()
            stream.use { input -> Files.newOutputStream(copy).use { input.copyTo(it) } }
            ZipFile(copy.toFile())
        } catch (e: IOException) {
            log.warn("could not open the vendored stdlib archive", e)
            null
        }
    }
}
