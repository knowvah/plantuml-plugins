import java.security.MessageDigest
import java.util.Properties

plugins {
    // 2.4 or newer, not 2.1.x: the IDE we compile against ships classes carrying
    // Kotlin 2.4.0 metadata, and an older compiler refuses to read them
    // ("incompatible version of Kotlin ... expected version is 2.1.0").
    // Keep this at or above the Kotlin used by the targeted platform.
    kotlin("jvm") version "2.5.0"
    id("org.jetbrains.intellij.platform") version "2.20.1"
}

group = providers.gradleProperty("pluginGroup").get()
version = providers.gradleProperty("pluginVersion").get()

repositories {
    mavenCentral()
    intellijPlatform { defaultRepositories() }
}

/**
 * An installed IDE to build against, instead of downloading one.
 *
 * The platform artifact is a ~1.2 GB `.dmg`, and a single read timeout during
 * that transfer discards the whole thing. Any locally installed JetBrains IDE
 * of a recent enough build serves the same purpose, so this is checked first.
 *
 * Set it in `local.properties` (gitignored), as `-PplatformLocalPath=…`, or via
 * the `IDEA_HOME` environment variable. Unset, the build falls back to
 * downloading `platformType`/`platformVersion`.
 */
// local.properties is read here rather than injected as a Gradle property from
// settings.gradle.kts: by the time a settings script runs, Gradle has already
// fixed the project-property map, so a late System.setProperty is silently
// ignored and the build quietly falls back to downloading.
fun localProperty(name: String): String? {
    val propertiesFile = file("local.properties")
    if (!propertiesFile.exists()) return null
    val properties = Properties()
    propertiesFile.inputStream().use { stream -> properties.load(stream) }
    return properties.getProperty(name)
}

val platformLocalPath: String? =
    (providers.gradleProperty("platformLocalPath").orNull
        ?: localProperty("platformLocalPath")
        ?: System.getenv("IDEA_HOME"))
        ?.trim()
        ?.takeIf { it.isNotEmpty() }

dependencies {
    intellijPlatform {
        if (platformLocalPath != null) {
            local(platformLocalPath)
        } else {
            create(
                providers.gradleProperty("platformType"),
                providers.gradleProperty("platformVersion"),
            )
        }
        // The Markdown preview extension point (D5) lives here. It is bundled
        // with every IDE this plugin targets, so it is a dependency, not a
        // download.
        bundledPlugin("org.intellij.plugins.markdown")

        // JCEF is what renders diagrams in both surfaces (D6), and as of the
        // 2026.x layout it is no longer part of the platform jars: it ships as
        // the bundled "Web Browser (JCEF)" plugin. Without these, every
        // com.intellij.ui.jcef and org.cef reference fails to resolve.
        //   intellij.platform.ui.jcef → JBCefApp, JBCefBrowser
        //   intellij.libraries.jcef   → org.cef.*, the JCEF library itself
        bundledModule("intellij.platform.ui.jcef")
        bundledModule("intellij.libraries.jcef")
    }
    implementation(kotlin("stdlib"))

    // Batch 6's Kotlin tasks each ship unit tests, and their boundaries forbid
    // editing this file — so the test framework belongs here, with the rest of
    // T12's build definition, rather than in whichever task hits it first.
    testImplementation("junit:junit:4.13.2")
}

tasks.named<Test>("test") {
    // The lexer tests are plain JUnit over pure functions; they need no IDE
    // instance, so nothing here spins one up.
    useJUnit()
}

kotlin {
    jvmToolchain(21)
}

intellijPlatform {
    // buildSearchableOptions launches a full headless IDE to pre-index this
    // plugin's settings for the Settings search box. That is the only task in
    // the build that needs the IDE *runtime* rather than its jars, it adds
    // minutes to every build, and the plugin ships two settings that are
    // trivially findable under "PlantUML". Off.
    buildSearchableOptions = false

    // instrumentCode compiles GUI .form files and weaves @NotNull assertions.
    // This plugin has no .form files, and against a local IDE install the task
    // resolves a bogus "<JDK_HOME>/Packages" path and fails outright. Nothing
    // is lost by skipping work there is none of.
    instrumentCode = false

    pluginConfiguration {
        ideaVersion {
            sinceBuild = providers.gradleProperty("pluginSinceBuild")
            // No untilBuild: the plugin uses no API narrow enough to justify
            // locking users out of the next release by default.
            untilBuild = provider { null }
        }
    }
}

// --- the committed-artifact guards (D3, D4) ---------------------------------

/**
 * Every generated file that is committed to plugin resources, with the pnpm
 * script that regenerates it. Both exist so `./gradlew runIde` works with no
 * Node toolchain (D4) — and both go stale silently, which is what these hashes
 * turn into a loud failure.
 */
val hashedArtifacts = listOf(
    "plantuml-bundle.js" to "bundle",
    "stdlib-assets.zip" to "build:assets",
)

val verifyBundleHash = tasks.register("verifyBundleHash") {
    description = "Fails the build when a committed resource does not match its .sha256 sidecar."
    group = "verification"

    val resources = layout.projectDirectory.dir("src/main/resources/plantuml")
    val checks = hashedArtifacts.map { (name, script) ->
        Triple(resources.file(name).asFile, resources.file("$name.sha256").asFile, script)
    }
    checks.forEach { (artifact, sidecar, _) ->
        inputs.file(artifact).withPropertyName(artifact.name)
        inputs.file(sidecar).withPropertyName(sidecar.name)
    }
    // Declaring an output is what lets Gradle mark the task UP-TO-DATE and skip
    // re-hashing 12 MB on every build.
    val stamp = layout.buildDirectory.file("verifyBundleHash/verified.txt")
    outputs.file(stamp)

    doLast {
        val verified = checks.joinToString("\n") { (artifact, sidecar, script) ->
            val refresh = "pnpm --filter plantuml-jetbrains run $script"
            if (!artifact.exists() || !sidecar.exists()) {
                throw GradleException(
                    "Missing ${artifact.name} or its .sha256 sidecar.\n" +
                        "Generate them:  $refresh",
                )
            }
            val actual = MessageDigest.getInstance("SHA-256")
                .digest(artifact.readBytes())
                .joinToString("") { "%02x".format(it) }
            val expected = sidecar.readText().trim().substringBefore(' ')
            if (actual != expected) {
                throw GradleException(
                    "${artifact.name} does not match its .sha256 sidecar — the committed file is stale.\n" +
                        "  expected $expected\n" +
                        "  actual   $actual\n" +
                        "Refresh it:  $refresh",
                )
            }
            "${artifact.name} $actual"
        }
        stamp.get().asFile.apply { parentFile.mkdirs() }.writeText(verified)
    }
}

// Guard every path that packages the bundle, not just buildPlugin — runIde and
// the verifier would otherwise happily launch a stale renderer.
tasks.named("processResources") { dependsOn(verifyBundleHash) }

// Surfaces which platform the build resolved, so "it is downloading again" is a
// visible fact rather than something inferred from network activity.
logger.lifecycle(
    if (platformLocalPath != null) "[plantuml] building against local IDE: $platformLocalPath"
    else "[plantuml] no platformLocalPath set — downloading " +
        "${providers.gradleProperty("platformType").get()}-" +
        "${providers.gradleProperty("platformVersion").get()}",
)
