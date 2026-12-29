import Testing
import UnicodeCore

struct TextRestorerTests {
    @Test("Automatic restoration mixes alphabets without folding units, ligatures, or natural text")
    func automatic() {
        let mixed = "𝓤𝓷𝓲𝓬𝓸𝓭𝓮 𝕀𝕄𝔼\n𝒶𝒷𝒸 𝐀𝟏𝟸Ⓓ ᴛᴇꜱᴛ ①②③ H₂O ℌℯℓℓℴ Ａ　９！"
        #expect(TextRestorer.restore(mixed) == "Unicode IME\nabc A12D test 123 H2O Hello A 9!")
        #expect(TextRestorer.restore("Ｗｅｂ𝟚⓪𝟚⑥👩🏽‍💻") == "Web2026👩🏽‍💻")
        #expect(TextRestorer.restore("𝚨 𝛑") == "Α π")
        let other = "Hello, 中文 ㍿ ﾚﾝｼﾞ résumé naïve Café e\u{0301} 👩🏽‍💻 🇯🇵! 1⃣ 2️⃣ 🅰️ K Å Ω ㎏ ﬀ \u{E0061}"
        #expect(Array(TextRestorer.restore(other).utf8) == Array(other.utf8))
        #expect(TextRestorer.restore("") == "")
        #expect(TextRestorer.restore("bdpq") == "bdpq")
    }

    @Test("Every source reproduces the complete printable ASCII table")
    func completeCatalog() {
        let ascii = String(decoding: Array(0x20...0x7E), as: UTF8.self)
        #expect(TextStyle.hostDisplayOrder.count == 33)
        for style in TextStyle.hostDisplayOrder {
            let styled = UnicodeTransformer.transform(ascii, style: style)
            let plain = TextRestorer.restore(styled, source: .style(style))
            let reapplied = UnicodeTransformer.transform(plain, style: style)
            #expect(Array(reapplied.utf8) == Array(styled.utf8), "\(style)")
        }
    }

    @Test("Manual and automatic case choices match the Web catalog", arguments: TextStyle.hostDisplayOrder)
    func caseCollisions(style: TextStyle) {
        let original = "HeLLoAbCd"
        let styled = UnicodeTransformer.transform(original, style: style)
        let expected = switch style {
        case .negativeCircled, .regionalIndicator, .squared, .negativeSquared: "HELLOABCD"
        case .parenthesized, .cjkThai, .curvy1, .curvy2, .curvy3, .fauxEthiopic, .smallCaps: "helloabcd"
        case .stroked: "HeLLoabCd"
        case .subscript: "helloabCd"
        case .inverted, .invertedBackwards: "heLLoAbCd"
        case .reversed, .reversedBackwards: "heLLoabCd"
        default: original
        }
        #expect(TextRestorer.restore(styled, source: .style(style)) == expected)
        let backwards = style == .reversedBackwards || style == .invertedBackwards
        #expect(TextRestorer.restore(styled) == (backwards ? String(expected.reversed()) : expected))
    }

    @Test("Borrowed letters require a complete matching word")
    func contextual() {
        #expect(TextRestorer.restore("Ḧëḷḷö Űńíćődé") == "Hello Unicode")
        #expect(TextRestorer.restore("éé é É ǝǝ ǝ 乃乃 ﾑﾚ ﾑ乃 乃ﾚ ﾑd") == "ee é É ee ǝ 乃乃 ﾑﾚ ab bl ﾑd")
        let separators = "Ｗ\u{FEFF}Ḧë\u{85}a\r\nŰń\tḦë"
        #expect(TextRestorer.restore(separators) == "W\u{FEFF}Ḧë\u{85}a\r\nUn\tHe")
        let explicit = TextRestorer.restore("é e\u{0301} 𝐀\u{0336}", source: .style(.acute))
        #expect(Array(explicit.utf8) == Array("e e\u{0301} 𝐀\u{0336}".utf8))
    }

    @Test("Backwards sources reverse graphemes after replacing scalars")
    func backwards() {
        let restored = TextRestorer.restore("漢ǝ\u{0301}👩🏽‍💻ꓯ", source: .style(.invertedBackwards))
        #expect(Array(restored.utf8) == Array("A👩🏽‍💻e\u{0301}漢".utf8))
        #expect(TextRestorer.restore("ɘↄi", source: .style(.reversedBackwards)) == "ice")
    }

    @Test("Flags, emoji presentation and keycaps survive automatic restoration")
    func emoji() {
        let text = "1⃣ #⃣ *⃣ X⃣ 2️⃣ 1⃣\u{0307} Ａ️ 🅰️ 🇺🇸!🇯🇵 🇦🇧🇨"
        #expect(TextRestorer.restore(text) == "1⃣ #⃣ *⃣ X 2️⃣ 1⃣ Ａ️ 🅰️ 🇺🇸!🇯🇵 ABC")
        #expect(TextRestorer.restore(text, source: .marks) == "1 # * X 2️⃣ 1 Ａ️ 🅰️ 🇺🇸!🇯🇵 🇦🇧🇨")
        #expect(TextRestorer.restore("🇯🇵", source: .style(.regionalIndicator)) == "JP")
    }

    @Test("All fixed overlay sequences and seeded Zalgo marks are removable")
    func effects() {
        let text = "汉A👩🏽‍💻"
        for effect in CombiningEffect.allCases {
            let styled = UnicodeTransformer.applyCombiningEffect(text, effect: effect)
            #expect(TextRestorer.restore(styled, source: .marks) == text, "\(effect)")
        }
        let zalgo = UnicodeTransformer.applyZalgo(text, count: 6, placement: .both, skipWhitespace: false, seed: 8)
        #expect(TextRestorer.restore(zalgo) == text)
    }

    @Test("Automatic mode protects single accents and both modes retain unknown marks")
    func accents() {
        let text = "𝔸\u{0336}𝔹\u{0336} a\u{0301}b\u{0308}c\u{0307}d\u{0306}e\u{0323}f\u{0323}\u{0336}"
        let auto = "AB a\u{0301}b\u{0308}c\u{0307}d\u{0306}e\u{0323}f\u{0323}"
        #expect(Array(TextRestorer.restore(text).utf8) == Array(auto.utf8))
        let marks = TextRestorer.restore(text, source: .marks)
        #expect(Array(marks.utf8) == Array("𝔸𝔹 abcde\u{0323}f\u{0323}".utf8))
    }
}
