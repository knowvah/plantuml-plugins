package com.knowvah.plantuml.lang

import com.intellij.lang.Language
import com.intellij.openapi.fileTypes.LanguageFileType
import javax.swing.Icon

/**
 * STUB (T13). Registered in plugin.xml from T12 so `buildPlugin` is a real
 * quality gate from batch 4 onward rather than one that only starts working in
 * batch 6. T13 replaces the body; the class name and `INSTANCE` field are
 * referenced by plugin.xml and must not move.
 */
object PlantUmlLanguage : Language("PlantUML")

object PlantUmlFileType : LanguageFileType(PlantUmlLanguage) {
    override fun getName(): String = "PlantUML"

    override fun getDescription(): String = "PlantUML diagram"

    override fun getDefaultExtension(): String = "puml"

    override fun getIcon(): Icon? = null
}
// No explicit INSTANCE field: a Kotlin `object` already compiles to one, which
// is exactly what plugin.xml's fieldName="INSTANCE" resolves. Declaring it as
// well is a JVM signature clash.
