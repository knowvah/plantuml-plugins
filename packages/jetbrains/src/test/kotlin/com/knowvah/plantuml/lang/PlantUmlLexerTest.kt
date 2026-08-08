package com.knowvah.plantuml.lang

import com.intellij.psi.TokenType
import com.intellij.psi.tree.IElementType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PlantUmlLexerTest {

    private data class Tok(val type: IElementType?, val text: String)

    private fun lex(source: String): List<Tok> {
        val lexer = PlantUmlLexer()
        lexer.start(source, 0, source.length, 0)
        val tokens = mutableListOf<Tok>()
        while (lexer.tokenType != null) {
            tokens += Tok(lexer.tokenType, source.substring(lexer.tokenStart, lexer.tokenEnd))
            lexer.advance()
        }
        return tokens
    }

    /** Tokens excluding whitespace — the ones a highlighter actually colors. */
    private fun significant(source: String): List<Tok> =
        lex(source).filter { it.type != TokenType.WHITE_SPACE }

    private fun typeOf(source: String, text: String): IElementType? =
        significant(source).firstOrNull { it.text == text }?.type

    // --- criterion 5: the tiling invariant -----------------------------------

    private fun assertTiles(source: String) {
        val tokens = lex(source)
        assertEquals("tokens must reproduce the input", source, tokens.joinToString("") { it.text })

        // And they must be contiguous, not merely concatenate to the same string.
        val lexer = PlantUmlLexer()
        lexer.start(source, 0, source.length, 0)
        var expected = 0
        while (lexer.tokenType != null) {
            assertEquals("token starts where the previous ended", expected, lexer.tokenStart)
            assertTrue("every token consumes at least one char", lexer.tokenEnd > lexer.tokenStart)
            expected = lexer.tokenEnd
            lexer.advance()
        }
        assertEquals("tokens must reach the end of input", source.length, expected)
    }

    @Test
    fun `tokens tile every input exactly`() {
        listOf(
            "",
            "@startuml\nAlice -> Bob: hi\n@enduml",
            "' a comment\n@startuml\n@enduml",
            "/' block\n   comment '/\nclass Foo",
            "!include <C4/C4_Context.puml>",
            "note over Alice: it's fine",
            "@startjson\n{\"a\": 1}\n@endjson",
            "A .. B\nC <|-- D\nE ..> F",
            "\"quoted string\" and \"unterminated",
            "!!!! garbage @@@ ####",
            "\n\n   \t\n",
            "skinparam backgroundColor #EEEBDC",
        ).forEach(::assertTiles)
    }

    @Test
    fun `unterminated constructs still tile`() {
        assertTiles("/' never closed")
        assertTiles("\"never closed")
        assertTiles("@")
        assertTiles("!")
    }

    // --- criterion 2: directives ---------------------------------------------

    @Test
    fun `startuml is a directive`() {
        assertEquals(PlantUmlTokenTypes.DIRECTIVE, typeOf("@startuml", "@startuml"))
    }

    @Test
    fun `the whole start and end family is recognized`() {
        listOf("@startuml", "@enduml", "@startjson", "@endjson", "@startgantt", "@startmindmap")
            .forEach { assertEquals(it, PlantUmlTokenTypes.DIRECTIVE, typeOf(it, it)) }
    }

    @Test
    fun `an at-word that is not a directive is plain text`() {
        assertEquals(PlantUmlTokenTypes.TEXT, typeOf("@mentions", "@mentions"))
    }

    // --- criterion 3: comments -----------------------------------------------

    @Test
    fun `a line comment runs to end of line and no further`() {
        val tokens = significant("' a comment\n@startuml")
        assertEquals(PlantUmlTokenTypes.COMMENT, tokens[0].type)
        assertEquals("' a comment", tokens[0].text)
        assertEquals(PlantUmlTokenTypes.DIRECTIVE, tokens[1].type)
    }

    @Test
    fun `an indented line comment is still a comment`() {
        assertEquals(PlantUmlTokenTypes.COMMENT, significant("   ' hi").first().type)
    }

    @Test
    fun `an apostrophe mid-line is text, not a comment`() {
        // "it's" appears constantly in labels; treating it as a comment would
        // grey out the rest of the line.
        val tokens = significant("note over A: it's fine")
        assertTrue(tokens.none { it.type == PlantUmlTokenTypes.COMMENT })
    }

    @Test
    fun `a block comment spans lines`() {
        val source = "/' one\ntwo '/"
        assertEquals(PlantUmlTokenTypes.COMMENT, lex(source).first().type)
        assertEquals(source, lex(source).first().text)
    }

    // --- criterion 4: arrows --------------------------------------------------

    @Test
    fun `an arrow between participants is an arrow token`() {
        assertEquals(PlantUmlTokenTypes.ARROW, typeOf("Alice -> Bob: hi", "->"))
    }

    @Test
    fun `arrow variants are recognized`() {
        listOf("->", "-->", "..>", "<|--", "<->", "==>")
            .forEach { assertEquals(it, PlantUmlTokenTypes.ARROW, typeOf("A $it B", it)) }
    }

    @Test
    fun `a single dash is text, not an arrow`() {
        assertEquals(PlantUmlTokenTypes.TEXT, typeOf("A - B", "-"))
    }

    // --- other categories -----------------------------------------------------

    @Test
    fun `preprocessor directives are recognized`() {
        assertEquals(PlantUmlTokenTypes.PREPROCESSOR, typeOf("!include foo.puml", "!include"))
        assertEquals(PlantUmlTokenTypes.PREPROCESSOR, typeOf("!define X 1", "!define"))
    }

    @Test
    fun `keywords are recognized case-insensitively`() {
        assertEquals(PlantUmlTokenTypes.KEYWORD, typeOf("class Foo", "class"))
        assertEquals(PlantUmlTokenTypes.KEYWORD, typeOf("Class Foo", "Class"))
        assertEquals(PlantUmlTokenTypes.KEYWORD, typeOf("participant A", "participant"))
    }

    @Test
    fun `a non-keyword identifier is text`() {
        assertEquals(PlantUmlTokenTypes.TEXT, typeOf("Alice -> Bob", "Alice"))
    }

    @Test
    fun `quoted strings are strings`() {
        assertEquals(PlantUmlTokenTypes.STRING, typeOf("""actor "Big User" as u""", """"Big User""""))
    }

    @Test
    fun `a string does not swallow the rest of the file when unterminated`() {
        val tokens = lex("\"oops\nclass Foo")
        assertEquals(PlantUmlTokenTypes.STRING, tokens.first().type)
        assertEquals("\"oops", tokens.first().text)
    }

    @Test
    fun `empty input yields no tokens`() {
        assertEquals(emptyList<Tok>(), lex(""))
    }
}
