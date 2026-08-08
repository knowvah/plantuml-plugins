package com.knowvah.plantuml.lang

import com.intellij.psi.tree.IElementType

/**
 * Token categories produced by [PlantUmlLexer].
 *
 * Lexical only — there is no parser and no PSI tree behind these. They exist to
 * drive syntax highlighting, which is the whole of this plugin's language
 * support.
 */
class PlantUmlTokenType(debugName: String) : IElementType(debugName, PlantUmlLanguage) {
    override fun toString(): String = "PlantUML:" + super.toString()
}

object PlantUmlTokenTypes {
    /** `' line comment` and `/' block comment '/`. */
    @JvmField val COMMENT = PlantUmlTokenType("COMMENT")

    /** `@startuml`, `@enduml`, and the rest of the `@start…`/`@end…` family. */
    @JvmField val DIRECTIVE = PlantUmlTokenType("DIRECTIVE")

    /** `!include`, `!define`, `!if`, … */
    @JvmField val PREPROCESSOR = PlantUmlTokenType("PREPROCESSOR")

    /** `class`, `participant`, `actor`, `note`, `activate`, `package`, … */
    @JvmField val KEYWORD = PlantUmlTokenType("KEYWORD")

    /** A double-quoted string. */
    @JvmField val STRING = PlantUmlTokenType("STRING")

    /** `->`, `-->`, `..>`, `<|--`, and friends. */
    @JvmField val ARROW = PlantUmlTokenType("ARROW")

    /** Anything else: identifiers, labels, punctuation. */
    @JvmField val TEXT = PlantUmlTokenType("TEXT")
}
