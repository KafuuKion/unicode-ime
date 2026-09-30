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

    @Test("Conversion never emits halfwidth spacing voicing marks")
    func noSpacingVoicingMarks() {
        let input = "ガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポヴヺｶﾞﾊﾟﾞﾟ"
        let outputScalars = HalfwidthKatakanaConverter.convert(input).unicodeScalars

        #expect(!outputScalars.contains("\u{FF9E}"))
        #expect(!outputScalars.contains("\u{FF9F}"))
        #expect(outputScalars.contains("\u{3099}"))
        #expect(outputScalars.contains("\u{309A}"))
    }

    @Test("Unrelated text and unsupported Kana are preserved without normalization")
    func preservesUnsupportedText() {
        let input = "ABC e\u{301} 漢字 ひらがな ヵヶヮヰヱヿㇰ 😀"
        let expected = "ABC e\u{301} 漢字 ﾋﾗｶ\u{3099}ﾅ ヵヶヮヰヱヿㇰ 😀"

        #expect(HalfwidthKatakanaConverter.convert(input) == expected)
        #expect(HalfwidthKatakanaConverter.convert("").isEmpty)
    }

    @Test("Hiragana converts to halfwidth Katakana with combining voicing marks")
    func hiraganaConversion() {
        let input = "あいうえお がぎぐげご ぱぴぷぺぽ ゔ ぁぃぅぇぉっゃゅょ"
        let expected = "ｱｲｳｴｵ ｶ\u{3099}ｷ\u{3099}ｸ\u{3099}ｹ\u{3099}ｺ\u{3099} ﾊ\u{309A}ﾋ\u{309A}ﾌ\u{309A}ﾍ\u{309A}ﾎ\u{309A} ｳ\u{3099} ｧｨｩｪｫｯｬｭｮ"

        #expect(HalfwidthKatakanaConverter.convert(input) == expected)
    }

    @Test("Conversion is idempotent")
    func idempotence() {
        let input = "ガ カ\u{3099} ｶ\u{FF9E} ｶ\u{3099} パ ヴ。「テスト」・ABC ヵ"
        let converted = HalfwidthKatakanaConverter.convert(input)

        #expect(HalfwidthKatakanaConverter.convert(converted) == converted)
    }
}
