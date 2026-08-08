// The JetBrains plugin is a standalone Gradle build. It is not part of the pnpm
// workspace's `pnpm -r` fan-out — its only tie to the JS side is the committed
// bundle under src/main/resources/plantuml/, which `pnpm run bundle` refreshes
// and `verifyBundleHash` guards.
plugins {
    id("org.gradle.toolchains.foojay-resolver-convention") version "0.10.0"
}

rootProject.name = "plantuml-jetbrains"
