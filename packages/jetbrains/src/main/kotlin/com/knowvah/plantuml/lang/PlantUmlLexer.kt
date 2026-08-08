package com.knowvah.plantuml.lang

import com.intellij.lexer.LexerBase
import com.intellij.psi.TokenType
import com.intellij.psi.tree.IElementType

/**
 * A hand-written lexer for PlantUML. Deliberately lexical only — no PSI, no
 * parser, no JFlex, and therefore no code-generation step in the Gradle build.
 *
 * **Invariant:** the tokens tile the input exactly. Every scan advances at least
 * one character and the next token starts where the previous one ended, so
 * concatenating every token's text reproduces the input. A lexer that drops or
 * duplicates characters corrupts highlighting in ways that look random, so the
 * tests assert this directly rather than trusting it.
 */
class PlantUmlLexer : LexerBase() {
    private var buffer: CharSequence = ""
    private var bufferEnd = 0
    private var tokenStart = 0
    private var tokenEnd = 0
    private var currentToken: IElementType? = null

    override fun start(buffer: CharSequence, startOffset: Int, endOffset: Int, initialState: Int) {
        this.buffer = buffer
        this.bufferEnd = endOffset
        this.tokenStart = startOffset
        this.tokenEnd = startOffset
        advance()
    }

    override fun getState(): Int = 0

    override fun getTokenType(): IElementType? = currentToken

    override fun getTokenStart(): Int = tokenStart

    override fun getTokenEnd(): Int = tokenEnd

    override fun getBufferSequence(): CharSequence = buffer

    override fun getBufferEnd(): Int = bufferEnd

    override fun advance() {
        tokenStart = tokenEnd
        if (tokenStart >= bufferEnd) {
            currentToken = null
            return
        }
        val scan = scanAt(tokenStart)
        currentToken = scan.type
        // max() is the tiling guarantee: a scanner that returned no progress
        // would otherwise spin forever on the same offset.
        tokenEnd = maxOf(scan.end, tokenStart + 1)
    }

    private data class Scan(val type: IElementType, val end: Int)

    private fun scanAt(pos: Int): Scan {
        val c = buffer[pos]
        return when {
            c.isWhitespace() -> Scan(TokenType.WHITE_SPACE, scanWhile(pos) { it.isWhitespace() })
            isBlockCommentStart(pos) -> Scan(PlantUmlTokenTypes.COMMENT, scanBlockComment(pos))
            isLineCommentStart(pos) -> Scan(PlantUmlTokenTypes.COMMENT, scanToLineEnd(pos))
            c == '@' -> Scan(directiveTypeAt(pos), scanWhile(pos + 1) { it.isLetter() })
            c == '!' -> Scan(PlantUmlTokenTypes.PREPROCESSOR, scanWhile(pos + 1) { it.isLetterOrDigit() || it == '_' })
            c == '"' -> Scan(PlantUmlTokenTypes.STRING, scanString(pos))
            isArrowChar(c) -> scanArrowOrText(pos)
            isWordChar(c) -> scanWord(pos)
            else -> Scan(PlantUmlTokenTypes.TEXT, pos + 1)
        }
    }

    /** Advance from [from] while [predicate] holds; returns the end offset. */
    private inline fun scanWhile(from: Int, predicate: (Char) -> Boolean): Int {
        var i = from
        while (i < bufferEnd && predicate(buffer[i])) i++
        return i
    }

    private fun isBlockCommentStart(pos: Int): Boolean =
        buffer[pos] == '/' && pos + 1 < bufferEnd && buffer[pos + 1] == '\''

    /**
     * A `'` opens a comment only at the start of a line (leading whitespace
     * aside). Mid-line apostrophes are ordinary text — they appear in labels.
     */
    private fun isLineCommentStart(pos: Int): Boolean {
        if (buffer[pos] != '\'') return false
        var i = pos - 1
        while (i >= 0 && buffer[i] != '\n') {
            if (!buffer[i].isWhitespace()) return false
            i--
        }
        return true
    }

    private fun scanBlockComment(pos: Int): Int {
        var i = pos + 2
        while (i < bufferEnd) {
            if (buffer[i] == '\'' && i + 1 < bufferEnd && buffer[i + 1] == '/') return i + 2
            i++
        }
        // Unterminated: the comment runs to end of file, which is what the IDE
        // should show while the author is still typing it.
        return bufferEnd
    }

    private fun scanToLineEnd(pos: Int): Int = scanWhile(pos) { it != '\n' }

    private fun scanString(pos: Int): Int {
        var i = pos + 1
        while (i < bufferEnd) {
            when (buffer[i]) {
                '\\' -> i++
                '"' -> return i + 1
                '\n' -> return i
            }
            i++
        }
        return bufferEnd
    }

    private fun directiveTypeAt(pos: Int): IElementType {
        val word = buffer.subSequence(pos, scanWhile(pos + 1) { it.isLetter() }).toString().lowercase()
        val isDirective = word.startsWith("@start") || word.startsWith("@end")
        return if (isDirective) PlantUmlTokenTypes.DIRECTIVE else PlantUmlTokenTypes.TEXT
    }

    private fun scanArrowOrText(pos: Int): Scan {
        val end = scanWhile(pos) { isArrowChar(it) }
        // A lone '-' or '.' is punctuation, not an arrow. Requiring two
        // characters keeps decimal points and hyphenated labels unhighlighted.
        val type = if (end - pos >= 2) PlantUmlTokenTypes.ARROW else PlantUmlTokenTypes.TEXT
        return Scan(type, end)
    }

    private fun scanWord(pos: Int): Scan {
        val end = scanWhile(pos) { isWordChar(it) }
        val word = buffer.subSequence(pos, end).toString().lowercase()
        val type = if (word in KEYWORDS) PlantUmlTokenTypes.KEYWORD else PlantUmlTokenTypes.TEXT
        return Scan(type, end)
    }

    private companion object {
        fun isWordChar(c: Char): Boolean = c.isLetterOrDigit() || c == '_'

        fun isArrowChar(c: Char): Boolean = c in "-.=<>|*o+"

        val KEYWORDS: Set<String> = setOf(
            // declarations
            "abstract", "actor", "agent", "artifact", "boundary", "card", "class",
            "cloud", "collections", "component", "control", "database", "entity",
            "enum", "file", "folder", "frame", "interface", "json", "label", "node",
            "object", "package", "participant", "queue", "rectangle", "stack",
            "state", "storage", "usecase",
            // flow
            "activate", "again", "alt", "as", "backward", "box", "break", "critical",
            "deactivate", "destroy", "detach", "else", "end", "endif", "fork",
            "group", "kill", "legend", "endlegend", "loop", "newpage", "note",
            "hnote", "rnote", "opt", "par", "ref", "repeat", "return", "split",
            "start", "stop", "while", "endwhile", "if", "then", "elseif",
            // style and layout
            "allowmixing", "autonumber", "caption", "footer", "header", "hide",
            "mainframe", "scale", "show", "skinparam", "sprite", "style",
            "endstyle", "title", "together", "top", "bottom", "left", "right",
            "direction", "of", "over", "on", "link",
        )
    }
}
