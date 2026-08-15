import Testing
@testable import UnicodeCore

struct DakutenConverterTests {
    @Test("Public marks and categories expose the approved options")
    func publicOptions() {
        #expect(KanaCombiningMark.allCases == [.dakuten, .handakuten])
        #expect(KanaCombiningMark.allCases.map(\.title) == ["Dakuten", "Handakuten"])
        #expect(
            DakutenCategory.allCases == [
                .lettersKanaHanNumbers,
                .punctuationAndSymbols,
                .emoji,
                .whitespace,
            ]
        )
        #expect(
            DakutenCategory.allCases.map(\.title) == [
                "Letters, Kana, Han, and Numbers",
                "Punctuation and Symbols",
                "Emoji",
                "Whitespace",
            ]
        )
    }

    @Test("Defaults include every non-whitespace category")
    func defaultCategories() {
        #expect(
            DakutenConverter.defaultCategories == [
                .lettersKanaHanNumbers,
                .punctuationAndSymbols,
                .emoji,
            ]
        )
        #expect(!DakutenConverter.defaultCategories.contains(.whitespace))

        let output = DakutenConverter.convert("A。😀 ", mark: .dakuten)
        #expect(Array(output.unicodeScalars) == [
            "A", "\u{3099}",
            "。", "\u{3099}",
            "😀", "\u{3099}",
            " ",
        ])
    }

    @Test("Each category can be selected independently")
    func individualCategories() {
        let input = "A。😀 "

        #expect(
            Array(DakutenConverter.convert(
                input,
                mark: .dakuten,
                categories: [.lettersKanaHanNumbers]
            ).unicodeScalars) == ["A", "\u{3099}", "。", "😀", " "]
        )
        #expect(
            Array(DakutenConverter.convert(
                input,
                mark: .dakuten,
                categories: [.punctuationAndSymbols]
            ).unicodeScalars) == ["A", "。", "\u{3099}", "😀", " "]
        )
        #expect(
            Array(DakutenConverter.convert(
                input,
                mark: .dakuten,
                categories: [.emoji]
            ).unicodeScalars) == ["A", "。", "😀", "\u{3099}", " "]
        )
        #expect(
            Array(DakutenConverter.convert(
                input,
                mark: .dakuten,
                categories: [.whitespace]
            ).unicodeScalars) == ["A", "。", "😀", " ", "\u{3099}"]
        )
    }

    @Test("Marks are appended after complete extended graphemes")
    func completeGraphemes() {
        let input = "e\u{301}👩‍💻"
        let output = DakutenConverter.convert(input, mark: .handakuten)

        #expect(Array(output.unicodeScalars) == [
            "e", "\u{301}", "\u{309A}",
            "👩", "\u{200D}", "💻", "\u{309A}",
        ])
    }

    @Test("Keycap and flag sequences are emoji while plain ASCII digits are numbers")
    func emojiSequencesAndASCIIArithmetic() {
        let input = "1 1️⃣ 🇯🇵"
        let output = DakutenConverter.convert(
            input,
            mark: .dakuten,
            categories: [.emoji]
        )

        #expect(Array(output.unicodeScalars) == [
            "1", " ",
            "1", "\u{FE0F}", "\u{20E3}", "\u{3099}", " ",
            "🇯", "🇵", "\u{3099}",
        ])
    }

    @Test("Punctuation and symbols share one category")
    func punctuationAndSymbols() {
        let output = DakutenConverter.convert(
            "!?©",
            mark: .dakuten,
            categories: [.punctuationAndSymbols]
        )

        #expect(Array(output.unicodeScalars) == [
            "!", "\u{3099}",
            "?", "\u{3099}",
            "©", "\u{3099}",
        ])
    }

    @Test("Both choices append their exact combining scalar")
    func exactMarkScalars() {
        #expect(
            Array(DakutenConverter.convert("カ", mark: .dakuten).unicodeScalars)
                == ["カ", "\u{3099}"]
        )
        #expect(
            Array(DakutenConverter.convert("ハ", mark: .handakuten).unicodeScalars)
                == ["ハ", "\u{309A}"]
        )
    }

    @Test("Empty input remains empty")
    func emptyInput() {
        #expect(DakutenConverter.convert("", mark: .dakuten).isEmpty)
    }
}
