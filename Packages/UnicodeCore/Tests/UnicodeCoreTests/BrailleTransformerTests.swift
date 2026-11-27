import Testing
@testable import UnicodeCore

struct BrailleTransformerTests {
    @Test("Braille encodes capitals, numbers, and common punctuation")
    func encodeIndicatorsAndPunctuation() {
        #expect(
            UnicodeTransformer.encodeBraille("Hello 42!")
                == "⠠⠓⠑⠇⠇⠕ ⠼⠙⠃⠖"
        )
        #expect(
            UnicodeTransformer.encodeBraille("PDF (a/b) & 50%")
                == "⠠⠠⠏⠙⠋ ⠐⠣⠁⠸⠌⠰⠃⠐⠜ ⠈⠯ ⠼⠑⠚⠨⠴"
        )
    }

    @Test("Braille uses safe wordsigns and strong groupsigns")
    func encodeContractions() {
        #expect(
            UnicodeTransformer.encodeBraille("the strong and with churching")
                == "⠮ ⠌⠗⠕⠝⠛ ⠯ ⠾ ⠡⠥⠗⠡⠬"
        )
        #expect(
            UnicodeTransformer.encodeBraille("but b can c")
                == "⠃ ⠰⠃ ⠉ ⠰⠉"
        )
    }

    @Test("Braille decoder makes deterministic contraction and punctuation choices")
    func decodeAmbiguities() {
        #expect(UnicodeTransformer.decodeBraille("⠃ ⠰⠃ ⠮") == "but b the")
        #expect(UnicodeTransformer.decodeBraille("⠆ ⠓⠊⠆") == "be hi;")
        #expect(UnicodeTransformer.decodeBraille("⠶⠓⠊⠶ ⠶") == "\"hi\" were")
        #expect(UnicodeTransformer.decodeBraille("⠓⠊⠖⠶") == "hi!\"")
        #expect(UnicodeTransformer.decodeBraille("⠬ ⠙⠢⠎⠑") == "ing dense")
    }

    @Test("Braille decodes long punctuation runs with the same contextual rules")
    func decodeLongPunctuationRuns() {
        let punctuation = String(repeating: "⠖", count: 16_384)
        let decoded = String(repeating: "!", count: 16_384)
        #expect(UnicodeTransformer.decodeBraille(punctuation) == decoded)
        #expect(UnicodeTransformer.decodeBraille("⠃\(punctuation)⠉ \(punctuation)⠃") == "b\(decoded)c \(decoded)but")
    }

    @Test("Braille round trips supported common English text")
    func supportedRoundTrip() {
        let input = "The quick brown fox said, \"I have 2 books!\""
        let encoded = UnicodeTransformer.encodeBraille(input)

        #expect(UnicodeTransformer.decodeBraille(encoded) == input)
        #expect(UnicodeTransformer.decodeBraille(UnicodeTransformer.encodeBraille("2b")) == "2b")
        #expect(
            UnicodeTransformer.decodeBraille(UnicodeTransformer.encodeBraille("be were his"))
                == "be were his"
        )
    }

    @Test("Braille preserves unsupported Unicode")
    func preservesUnsupportedUnicode() {
        let input = "A漢👩🏽‍💻"
        let encoded = UnicodeTransformer.encodeBraille(input)

        #expect(encoded == "⠠⠁漢👩🏽‍💻")
        #expect(UnicodeTransformer.decodeBraille(encoded) == input)
    }

    @Test("Empty Braille input remains empty")
    func emptyInput() {
        #expect(UnicodeTransformer.encodeBraille("").isEmpty)
        #expect(UnicodeTransformer.decodeBraille("").isEmpty)
    }
}
