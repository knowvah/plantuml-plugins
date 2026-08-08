package com.knowvah.plantuml

import com.intellij.openapi.util.IconLoader
import javax.swing.Icon

object PlantUmlIcons {
    /** 16x16 file-type icon, shown in the project tree and editor tabs. */
    @JvmField
    val FILE: Icon = IconLoader.getIcon("/icons/plantuml.svg", PlantUmlIcons::class.java)
}
