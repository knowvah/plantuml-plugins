package com.knowvah.plantuml.lang

import com.intellij.openapi.fileTypes.LanguageFileType
import com.knowvah.plantuml.PlantUmlIcons
import javax.swing.Icon

/**
 * The `.puml` file type. `plugin.xml` references this class and its generated
 * `INSTANCE` field by name — a Kotlin `object` compiles to exactly that field,
 * so declaring one explicitly is a JVM signature clash.
 */
object PlantUmlFileType : LanguageFileType(PlantUmlLanguage) {
    override fun getName(): String = "PlantUML"

    override fun getDescription(): String = "PlantUML diagram"

    override fun getDefaultExtension(): String = "puml"

    override fun getIcon(): Icon = PlantUmlIcons.FILE
}
