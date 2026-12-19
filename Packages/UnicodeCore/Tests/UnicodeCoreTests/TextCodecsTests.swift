import Testing
import UnicodeCore

struct TextCodecsTests {
    @Test func encodesBase64AndDecodesBothAlphabets() throws {
        let examples = [
            ("", "", ""),
            ("f", "Zg==", "Zg"),
            ("fo", "Zm8=", "Zm8"),
            ("foo", "Zm9v", "Zm9v"),
            ("🫠", "8J+roA==", "8J-roA"),
            ("\u{10FFFF}", "9I+/vw==", "9I-_vw"),
            ("\u{FEFF}e\u{0301}你\u{0}", "77u/ZcyB5L2gAA==", "77u_ZcyB5L2gAA"),
        ]
        for (input, standard, urlSafe) in examples {
            #expect(UnicodeTransformer.encodeBase64(input) == standard)
            #expect(UnicodeTransformer.encodeBase64(input, urlSafe: true) == urlSafe)
            #expect(Array(try UnicodeTransformer.decodeBase64(standard).utf8) == Array(input.utf8))
            #expect(Array(try UnicodeTransformer.decodeBase64(urlSafe).utf8) == Array(input.utf8))
        }
        #expect(try UnicodeTransformer.decodeBase64(" \t\r\nZ g\t=\r= ") == "f")
        #expect(try UnicodeTransformer.decodeBase64("9I-_vw==") == "\u{10FFFF}")
        #expect(try UnicodeTransformer.decodeBase64(" \t\r\n") == "")
        #expect(try UnicodeTransformer.decodeBase64("77u/") == "\u{FEFF}")
    }

    @Test(arguments: ["Z", "=", "Zg=", "Zg===", "Zm9v=", "=Zg=", "Z=g=", "Zg==A", "Zg$=", "Zg\u{00A0}", "Zg\u{0B}", "Zh==", "Zh", "Zm9=", "Zm9", "9I+_vw==", "9I-/vw=="])
    func rejectsInvalidOrNoncanonicalBase64(_ input: String) {
        #expect(throws: TextCodecError.invalidBase64) {
            try UnicodeTransformer.decodeBase64(input)
        }
    }

    @Test(arguments: ["/w==", "/w", "wK8=", "7aCA", "8J8="])
    func rejectsBase64ThatDoesNotContainValidUTF8(_ input: String) {
        #expect(throws: TextCodecError.invalidUTF8) {
            try UnicodeTransformer.decodeBase64(input)
        }
    }

    @Test func convertsOnlyPrintableASCIITagScalars() {
        let input = "\u{E0001}\u{E001F}\u{E0020}你\u{E0041}\u{E007E}\u{E007F}\u{FEFF}e\u{0301}"
        let expected = "\u{E0001}\u{E001F} 你A~\u{E007F}\u{FEFF}e\u{0301}"
        #expect(Array(UnicodeTransformer.fromTagCharacters(input).utf8) == Array(expected.utf8))
        #expect(UnicodeTransformer.fromTagCharacters(UnicodeTransformer.toTagCharacters("~abc 123 中😀")) == "~abc 123 中😀")
        #expect(UnicodeTransformer.fromTagCharacters("") == "")
    }

    @Test func emojiWireFormatsMatchTheirScalarMappings() throws {
        #expect(try UnicodeTransformer.encodeEmoji("hello", carrier: "😀") == "😀\u{E0158}\u{E0155}\u{E015C}\u{E015C}\u{E015F}")
        #expect(try UnicodeTransformer.decodeEmoji("😀\u{E0158}\u{E0155}\u{E015C}\u{E015C}\u{E015F}") == "hello")
        #expect(try UnicodeTransformer.encodeEmoji("\nA", carrier: "🍎", badApple: true) == "🍎\u{FE0A}\u{E0141}")
        #expect(try UnicodeTransformer.decodeEmoji("🍎\u{FE0A}\u{E0141}", badApple: true) == "\nA")
    }

    @Test(arguments: ["😀", "❤", "❤️", "👩🏽‍💻", "🏳️‍🌈", "👨‍👩‍👧‍👦", "🇨🇳", "#️⃣", "*⃣", "👍🏿", "🏴\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}"])
    func roundTripsWithEachCarrier(_ carrier: String) throws {
        for input in ["\u{FEFF}e\u{0301}你😀\u{0}\u{0F}", "\u{0F}", "\u{0F}\u{0F}A"] {
            for badApple in [false, true] {
                let encoded = try UnicodeTransformer.encodeEmoji(input, carrier: carrier, badApple: badApple)
                #expect(encoded.utf8.starts(with: carrier.utf8))
                #expect(Array(try UnicodeTransformer.decodeEmoji(encoded, badApple: badApple).utf8) == Array(input.utf8))
            }
        }
    }

    @Test func resolvesPresentationSelectorAndLeadingByteCollision() throws {
        #expect(try UnicodeTransformer.encodeEmoji("\u{0F}", carrier: "❤") == "❤\u{FE0F}\u{FE0F}")
        #expect(try UnicodeTransformer.encodeEmoji("\u{0F}", carrier: "❤️") == "❤\u{FE0F}\u{FE0F}")
        #expect(try UnicodeTransformer.encodeEmoji("\u{0F}", carrier: "🇨🇳") == "🇨🇳\u{FE0F}\u{FE0F}")
        #expect(try UnicodeTransformer.decodeEmoji("🇨🇳\u{FE0F}\u{FE0F}") == "\u{0F}")
        #expect(try UnicodeTransformer.decodeEmoji("❤️\u{E0158}") == "h")
        #expect(try UnicodeTransformer.encodeEmoji("", carrier: "") == "")
        #expect(try UnicodeTransformer.decodeEmoji("") == "")
    }

    @Test(arguments: ["", " A", "A", "1", "#", "1️", "🏽", "🇨", "🇨🇳🇯", "❤︎", "😀😀", "😀\u{0301}", "😀🏽", "😀\u{200D}", "😀\u{E0158}", "❤\u{FE0F}\u{FE0F}", "🏴\u{E0067}\u{E0062}\u{E007F}"])
    func rejectsInvalidOrAlreadyEncodedCarrier(_ carrier: String) {
        #expect(throws: TextCodecError.invalidEmoji) {
            try UnicodeTransformer.encodeEmoji("x", carrier: carrier)
        }
    }

    @Test(arguments: ["A\u{E0158}", "😀😀\u{E0158}", "\u{FE01}", "😀\u{E0158}x", "😀\u{E0158}\u{200D}💻\u{E0158}"])
    func rejectsPayloadWithAnInvalidCarrier(_ input: String) {
        #expect(throws: TextCodecError.invalidEmoji) {
            try UnicodeTransformer.decodeEmoji(input)
        }
    }

    @Test func rejectsMissingDataOutOfRangeScalarsAndInvalidUTF8() {
        for input in ["😀", "❤️", "🇨🇳\u{FE0F}\u{FE01}", "😀\u{E01F0}", "😀\u{E01FF}"] {
            #expect(throws: TextCodecError.invalidEmojiPayload) {
                try UnicodeTransformer.decodeEmoji(input)
            }
        }
        #expect(throws: TextCodecError.invalidEmojiPayload) {
            try UnicodeTransformer.decodeEmoji("🍎\u{E010F}", badApple: true)
        }
        #expect(throws: TextCodecError.invalidUTF8) {
            try UnicodeTransformer.decodeEmoji("😀\u{E01EF}")
        }
        #expect(throws: TextCodecError.invalidUTF8) {
            try UnicodeTransformer.decodeEmoji("🍎\u{E01FF}", badApple: true)
        }
    }
}
