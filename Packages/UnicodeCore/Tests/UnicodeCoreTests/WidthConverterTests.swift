import Foundation
import Testing
@testable import UnicodeCore

struct WidthConverterTests {
    private func expectScalars(_ actual: String, _ expected: String, sourceLocation: SourceLocation = #_sourceLocation) {
        #expect(Array(actual.unicodeScalars) == Array(expected.unicodeScalars), sourceLocation: sourceLocation)
    }

    @Test("Halfwidth conversion follows current Web vectors including non-Kana width pairs")
    func halfwidth() {
        let input = "ＡＢＣ　１２３！～￥ ガ ガ ｶﾞ パ ヴ ヷ。「テスト」・ー ㄱ ←"
        let output = UnicodeTransformer.toHalfwidth(input)
        expectScalars(output, "ABC 123!~¥ ｶ゙ ｶ゙ ｶ゙ ﾊ゚ ｳ゙ ﾜ゙｡｢ﾃｽﾄ｣･ｰ ﾡ ￩")
        expectScalars(UnicodeTransformer.toHalfwidth(output), output)
        let untouched = "ひらがな ヵヶヮヰヱヸヿ 漢字 é é 😀\n"
        expectScalars(UnicodeTransformer.toHalfwidth(untouched), untouched)
        expectScalars(UnicodeTransformer.toHalfwidthKatakana(input), output)
    }

    @Test("Fullwidth composes voiced Katakana and reverses every supported width pair")
    func fullwidth() {
        expectScalars(
            UnicodeTransformer.toFullwidth("AB 1!~¥ ｶﾞ ﾊﾟ ｳﾞ ﾜﾞ ｶ゙｡｢ﾃｽﾄ｣･ｰ ﾡ ￩ ﾞ"),
            "ＡＢ　１！～￥　ガ　パ　ヴ　ヷ　ガ。「テスト」・ー　ㄱ　←　゛"
        )
        let wide = "ＡＢＣ　ガパヴヷ。「テスト」・ーㄱ←"
        expectScalars(UnicodeTransformer.toFullwidth(UnicodeTransformer.toHalfwidth(wide)), wide)
        let narrow = "ABC ｶ゙ﾊ゚｡｢ﾃｽﾄ｣･ｰﾡ￩"
        expectScalars(UnicodeTransformer.toHalfwidth(UnicodeTransformer.toFullwidth(narrow)), narrow)
        expectScalars(UnicodeTransformer.toFullwidth("ひらがな 漢字 😀\n"), "ひらがな　漢字　😀\n")
    }

    @Test("Standalone voicing marks keep their width pair; marks after narrow Kana combine")
    func voicing() {
        expectScalars(UnicodeTransformer.toHalfwidth("゛゜ A゛ か゜ ガ゛"), "ﾞﾟ Aﾞ かﾟ ｶ゙ﾞ")
        expectScalars(UnicodeTransformer.toFullwidth("ﾞﾟ Aﾞ かﾟ"), "゛゜　Ａ゛　か゜")
        expectScalars(UnicodeTransformer.toHalfwidth("カ゛ ハ゜ ｶ゛ ﾊﾟ ｱ゛ ｰ゛"), "ｶ゙ ﾊ゚ ｶ゙ ﾊ゚ ｱ゙ ｰ゙")
        expectScalars(UnicodeTransformer.toFullwidth("ｶ゛ ﾊ゜ ｶﾞ ﾊ゚ ｱﾞ"), "ガ　パ　ガ　パ　ア゙")
        expectScalars(UnicodeTransformer.toHalfwidth("A゙"), "A゙")
        expectScalars(UnicodeTransformer.toFullwidth("A゙"), "Ａ゙")
        for input in ["゛゜ A゛ ガ゛ カ゛ ｶ゛ ﾊﾟ ｰ゛", "ﾞﾟ Aﾞ ｶ゛ ﾊ゜ ｱﾞ"] {
            let narrow = UnicodeTransformer.toHalfwidth(input)
            let wide = UnicodeTransformer.toFullwidth(input)
            expectScalars(UnicodeTransformer.toHalfwidth(narrow), narrow)
            expectScalars(UnicodeTransformer.toFullwidth(wide), wide)
            expectScalars(UnicodeTransformer.toHalfwidth(UnicodeTransformer.toFullwidth(narrow)), narrow)
        }
    }

    @Test("Kana conversions preserve unsupported scalars and spacing voicing marks")
    func kana() {
        expectScalars(UnicodeTransformer.toHiragana("カタカナ ヴァ ヵヶ ヽヾ ヷ ｶﾞｷﾞｰ ・ー ABC 漢字"), "かたかな ゔぁ ゕゖ ゝゞ わ゙ がぎー ・ー ABC 漢字")
        expectScalars(UnicodeTransformer.toKatakana("ひらがな ゔぁ ゕゖ ゝゞ わ゙ ゟ ABC ｶ"), "ヒラガナ ヴァ ヵヶ ヽヾ ヷ ゟ ABC ｶ")
        expectScalars(UnicodeTransformer.toKatakana(UnicodeTransformer.toHiragana("ヷヸヹヺ")), "ヷヸヹヺ")
        expectScalars(UnicodeTransformer.toHiragana("\u{1B164}"), "\u{1B150}")
        expectScalars(UnicodeTransformer.toHiragana("ｶ゛ ﾊ゜ ｶﾞ カ゛ ゛"), "が ぱ が か゛ ゛")
        expectScalars(UnicodeTransformer.toKatakana("か゛ ﾞ"), "カ゛ ﾞ")
        for convert in [UnicodeTransformer.toHiragana, UnicodeTransformer.toKatakana] {
            let once = convert("カタカナ ひらがな ﾊﾟ")
            expectScalars(convert(once), once)
        }
    }

    @Test("Width conversions retain Unicode compatibility semantics for every BMP scalar")
    func compatibilityPairs() {
        for value in UInt32(0)...0xFFFF {
            guard let scalar = Unicode.Scalar(value) else { continue }
            let input = String(scalar)
            for convert in [UnicodeTransformer.toHalfwidth, UnicodeTransformer.toFullwidth] {
                let output = convert(input)
                if Array(output.unicodeScalars) != [scalar] && ![0xFF9E, 0xFF9F, 0x309B, 0x309C].contains(value) {
                    expectScalars(output.decomposedStringWithCompatibilityMapping, input.decomposedStringWithCompatibilityMapping)
                }
            }
            if (0xFF01...0xFFEE).contains(value), input.precomposedStringWithCompatibilityMapping != input {
                let convert = value <= 0xFF60 || (0xFFE0...0xFFE6).contains(value)
                    ? UnicodeTransformer.toHalfwidth : UnicodeTransformer.toFullwidth
                #expect(Array(convert(input).unicodeScalars) != [scalar])
            }
        }
    }

    @Test("Tag conversion hides printable ASCII and accurately counts its tag scalars")
    func tag() {
        let output = UnicodeTransformer.toTagCharacters("A~ é")
        #expect(output.unicodeScalars.map(\.value) == [0xE0041, 0xE007E, 0xE0020, 0xE9])
        #expect(UnicodeTransformer.tagScalarCount(output) == 3)
        #expect(UnicodeTransformer.tagScalarCount("\u{E001F}\u{E0020}\u{E007E}\u{E007F}" ) == 2)
    }

    @Test("Style catalog matches five Web groups without duplicating transformation operations")
    func catalog() {
        #expect(TextStyle.hostStyleGroups.map(\.count) == [10, 2, 7, 6, 8])
        #expect(TextStyle.hostDisplayOrder.count == 33)
        #expect(Set(TextStyle.hostDisplayOrder).count == 33)
        #expect(TextStyle.hostDisplayOrder == TextStyle.hostStyleGroups.flatMap { $0 })
        #expect(!TextStyle.hostDisplayOrder.contains(.fullwidth))
        #expect(!TextStyle.hostDisplayOrder.contains(.tag))
        #expect(Array(TextStyle.hostDisplayOrder.prefix(4)) == [.sans, .sansBold, .sansItalic, .sansBoldItalic])
    }
}
