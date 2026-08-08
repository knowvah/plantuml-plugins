package com.knowvah.plantuml.lang

import com.intellij.lang.Language

/** The PlantUML language. Registered against `.puml`, `.iuml` and `.plantuml`. */
object PlantUmlLanguage : Language("PlantUML") {
    private fun readResolve(): Any = PlantUmlLanguage

    override fun getDisplayName(): String = "PlantUML"

    override fun isCaseSensitive(): Boolean = false
}
