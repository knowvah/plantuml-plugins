package com.knowvah.plantuml.preview

import com.intellij.openapi.editor.Document
import com.intellij.openapi.editor.event.DocumentEvent
import com.intellij.openapi.editor.event.DocumentListener
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorState
import com.intellij.openapi.fileEditor.FileEditorStateLevel
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.util.UserDataHolderBase
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.util.Alarm
import java.beans.PropertyChangeListener
import javax.swing.JComponent

/**
 * The preview half of the `.puml` split editor — the diagram beside the source.
 *
 * Re-renders are debounced. `renderSync` blocks the thread it runs on, and in
 * JCEF that thread is the UI thread, so rendering per keystroke would stutter
 * the editor for anything but a trivial diagram.
 */
class PlantUmlPreviewEditor(
    private val virtualFile: VirtualFile,
) : UserDataHolderBase(), FileEditor {

    private val panel = PlantUmlPreviewPanel()

    private val alarm = Alarm(Alarm.ThreadToUse.SWING_THREAD, this)

    private val document: Document? = FileDocumentManager.getInstance().getDocument(virtualFile)

    init {
        Disposer.register(this, panel)
        document?.addDocumentListener(
            object : DocumentListener {
                override fun documentChanged(event: DocumentEvent) = scheduleRefresh()
            },
            this,
        )
        refresh()
    }

    private fun scheduleRefresh() {
        // Cancel first: the point is one render after typing stops, not one per
        // keystroke delayed by the same interval.
        alarm.cancelAllRequests()
        alarm.addRequest(::refresh, DEBOUNCE_MS)
    }

    private fun refresh() {
        panel.setSource(document?.text.orEmpty())
    }

    override fun getComponent(): JComponent = panel.component

    override fun getPreferredFocusedComponent(): JComponent? = panel.component

    override fun getName(): String = NAME

    override fun getFile(): VirtualFile = virtualFile

    override fun setState(state: FileEditorState) = Unit

    override fun getState(level: FileEditorStateLevel): FileEditorState = FileEditorState.INSTANCE

    /** The text editor owns the document; this side only displays it. */
    override fun isModified(): Boolean = false

    override fun isValid(): Boolean = virtualFile.isValid

    override fun addPropertyChangeListener(listener: PropertyChangeListener) = Unit

    override fun removePropertyChangeListener(listener: PropertyChangeListener) = Unit

    override fun dispose() = Unit

    companion object {
        const val NAME = "PlantUML Preview"

        /** Long enough to swallow a burst of typing, short enough to feel live. */
        const val DEBOUNCE_MS = 300
    }
}
