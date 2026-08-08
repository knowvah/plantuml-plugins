package com.knowvah.plantuml.preview

import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorPolicy
import com.intellij.openapi.fileEditor.FileEditorProvider
import com.intellij.openapi.fileEditor.TextEditor
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.impl.text.TextEditorProvider
import com.intellij.openapi.fileTypes.FileType
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.knowvah.plantuml.lang.PlantUmlFileType

/**
 * Opens `.puml` files as source-plus-preview (D6).
 *
 * `plugin.xml` names this class, so its fully qualified name is a contract.
 */
class PlantUmlPreviewEditorProvider : FileEditorProvider, DumbAware {

    override fun accept(project: Project, file: VirtualFile): Boolean = accepts(file.fileType)

    override fun createEditor(project: Project, file: VirtualFile): FileEditor {
        val textEditor = TextEditorProvider.getInstance().createEditor(project, file) as TextEditor
        return TextEditorWithPreview(
            textEditor,
            PlantUmlPreviewEditor(file),
            PlantUmlPreviewEditor.NAME,
            TextEditorWithPreview.Layout.SHOW_EDITOR_AND_PREVIEW,
        )
    }

    override fun getEditorTypeId(): String = EDITOR_TYPE_ID

    /**
     * This provider supplies the text editor itself, wrapped in the split view.
     * Leaving the default editor in place would put the same file in two tabs.
     */
    override fun getPolicy(): FileEditorPolicy = FileEditorPolicy.HIDE_DEFAULT_EDITOR

    companion object {
        const val EDITOR_TYPE_ID = "plantuml-preview"

        /**
         * The file-type test behind [accept], separated so it is checkable
         * without an IDE instance.
         */
        fun accepts(fileType: FileType): Boolean = fileType == PlantUmlFileType
    }
}
