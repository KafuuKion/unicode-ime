import Testing
@testable import UnicodeCore

struct HalfwidthKatakanaConverterTests {
    @Test("Every defined fullwidth punctuation and Katakana base maps explicitly")
    func completeFullwidthMappings() {
        let input = "。「」、・ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン"
        let expected = "｡｢｣､･ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ"

        #expect(HalfwidthKatakanaConverter.convert(input) == expected)
    }

    @Test("Existing halfwidth punctuation and Katakana bases remain unchanged")
    func halfwidthBasesRemainUnchanged() {
        let input = "｡｢｣､･ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ"

        #expect(HalfwidthKatakanaConverter.convert(input) == input)
    }

    @Test("Precomposed, decomposed, and halfwidth voiced variants have identical scalar output")
    func voicedVariants() {
        let expectedScalars: [Unicode.Scalar] = ["\u{FF76}", "\u{3099}"]
        let inputs = [
            "\u{30AC}",
            "\u{30AB}\u{3099}",
            "\u{FF76}\u{FF9E}",
            "\u{FF76}\u{3099}",
        ]

        for input in inputs {
            #expect(Array(HalfwidthKatakanaConverter.convert(input).unicodeScalars) == expectedScalars)
        }
    }

    @Test("Handakuten and voiced U use combining marks")
    func handakutenAndVoicedU() {
        #expect(
            Array(HalfwidthKatakanaConverter.convert("\u{30D1}").unicodeScalars)
                == ["\u{FF8A}", "\u{309A}"]
        )
        #expect(
            Array(HalfwidthKatakanaConverter.convert("\u{30F4}").unicodeScalars)
                == ["\u{FF73}", "\u{3099}"]
        )
    }

    @Test("Voicing marks after Katakana combine and standalone spacing marks remain standalone")
    func noSpacingVoicingMarks() {
        let input = "ガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポヴヺｶﾞﾊﾟ"
        let outputScalars = HalfwidthKatakanaConverter.convert(input).unicodeScalars

        #expect(!outputScalars.contains("\u{FF9E}"))
        #expect(!outputScalars.contains("\u{FF9F}"))
        #expect(outputScalars.contains("\u{3099}"))
        #expect(outputScalars.contains("\u{309A}"))
        #expect(HalfwidthKatakanaConverter.convert("ﾞﾟ") == "ﾞﾟ")
        #expect(HalfwidthKatakanaConverter.convert("゛゜") == "ﾞﾟ")
    }

    @Test("Unrelated text and unsupported Kana are preserved without normalization")
    func preservesUnsupportedText() {
        let input = "ABC e\u{301} 漢字 ひらがな ヵヶヮヰヱヿㇰ 😀"
        let expected = input

        #expect(HalfwidthKatakanaConverter.convert(input) == expected)
        #expect(HalfwidthKatakanaConverter.convert("").isEmpty)
    }

    @Test("Width conversion preserves Hiragana")
    func hiraganaConversion() {
        let input = "あいうえお がぎぐげご ぱぴぷぺぽ ゔ ぁぃぅぇぉっゃゅょ"
        let expected = input

        #expect(HalfwidthKatakanaConverter.convert(input) == expected)
    }

    @Test("Conversion is idempotent")
    func idempotence() {
        let input = "ガ カ\u{3099} ｶ\u{FF9E} ｶ\u{3099} パ ヴ。「テスト」・ABC ヵ"
        let converted = HalfwidthKatakanaConverter.convert(input)

        #expect(HalfwidthKatakanaConverter.convert(converted) == converted)
    }
}
