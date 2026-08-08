package com.knowvah.plantuml.lang

import com.intellij.lexer.Lexer
import com.intellij.openapi.editor.colors.TextAttributesKey
import com.intellij.openapi.editor.colors.TextAttributesKey.createTextAttributesKey
import com.intellij.openapi.editor.DefaultLanguageHighlighterColors as Default
import com.intellij.openapi.fileTypes.SyntaxHighlighterBase
import com.intellij.psi.tree.IElementType

/**
 * Maps lexer tokens to colors.
 *
 * Every key falls back to a `DefaultLanguageHighlighterColors` entry rather than
 * a hardcoded color, so PlantUML files follow whichever IDE theme is active
 * instead of fighting it.
 */
class PlantUmlSyntaxHighlighter : SyntaxHighlighterBase() {

    override fun getHighlightingLexer(): Lexer = PlantUmlLexer()

    override fun getTokenHighlights(tokenType: IElementType): Array<TextAttributesKey> =
        when (tokenType) {
            PlantUmlTokenTypes.COMMENT -> COMMENT_KEYS
            PlantUmlTokenTypes.DIRECTIVE -> DIRECTIVE_KEYS
            PlantUmlTokenTypes.PREPROCESSOR -> PREPROCESSOR_KEYS
            PlantUmlTokenTypes.KEYWORD -> KEYWORD_KEYS
            PlantUmlTokenTypes.STRING -> STRING_KEYS
            PlantUmlTokenTypes.ARROW -> ARROW_KEYS
            else -> EMPTY_KEYS
        }

    companion object {
        val COMMENT: TextAttributesKey =
            createTextAttributesKey("PLANTUML_COMMENT", Default.LINE_COMMENT)
        val DIRECTIVE: TextAttributesKey =
            createTextAttributesKey("PLANTUML_DIRECTIVE", Default.METADATA)
        val PREPROCESSOR: TextAttributesKey =
            createTextAttributesKey("PLANTUML_PREPROCESSOR", Default.METADATA)
        val KEYWORD: TextAttributesKey =
            createTextAttributesKey("PLANTUML_KEYWORD", Default.KEYWORD)
        val STRING: TextAttributesKey =
            createTextAttributesKey("PLANTUML_STRING", Default.STRING)
        val ARROW: TextAttributesKey =
            createTextAttributesKey("PLANTUML_ARROW", Default.OPERATION_SIGN)

        private val COMMENT_KEYS = arrayOf(COMMENT)
        private val DIRECTIVE_KEYS = arrayOf(DIRECTIVE)
        private val PREPROCESSOR_KEYS = arrayOf(PREPROCESSOR)
        private val KEYWORD_KEYS = arrayOf(KEYWORD)
        private val STRING_KEYS = arrayOf(STRING)
        private val ARROW_KEYS = arrayOf(ARROW)
        private val EMPTY_KEYS = emptyArray<TextAttributesKey>()
    }
}
