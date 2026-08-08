package com.knowvah.plantuml.preview

import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorPolicy
import com.intellij.openapi.fileEditor.FileEditorProvider
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile

/**
 * STUB (T15). Declines every file for now, so registering it in plugin.xml
 * changes no behavior while still proving the registration loads. T15 replaces
 * the body with the TextEditorWithPreview split editor (D6).
 */
class PlantUmlPreviewEditorProvider : FileEditorProvider {
    override fun accept(project: Project, file: VirtualFile): Boolean = false

    override fun createEditor(project: Project, file: VirtualFile): FileEditor =
        throw UnsupportedOperationException("T15 has not implemented the preview editor yet")

    override fun getEditorTypeId(): String = "plantuml-preview"

    override fun getPolicy(): FileEditorPolicy = FileEditorPolicy.PLACE_AFTER_DEFAULT_EDITOR
}
