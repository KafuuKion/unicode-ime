import Testing
@testable import UnicodeCore

struct CombiningEffectTransformerTests {
    @Test("Fixed combining catalog matches every baseline overlay")
    func completeFixedCatalog() {
        let expected: [(CombiningEffect, String)] = [
            (.overline, "\u{0305}"), (.doubleOverline, "\u{033F}"),
            (.longCenter, "\u{0336}"), (.shortCenter, "\u{0335}"),
            (.shortUnderline, "\u{0320}"), (.underline, "\u{0332}"),
            (.verticalLine, "\u{20D2}"), (.doubleVertical, "\u{20E6}"),
            (.slash, "\u{0338}"), (.backslash, "\u{20E5}"),
            (.doubleSlash, "\u{20EB}"), (.dot, "\u{0307}"),
            (.manyDots, "\u{20DC}"), (.underDots, "\u{20E8}"),
            (.smileys, "\u{0306}\u{0308}"), (.overXed, "\u{033D}"),
            (.underXed, "\u{0353}"), (.multiXed, "\u{0353}\u{033D}"),
            (.starburst, "\u{0489}"), (.understar, "\u{0359}"),
            (.overstar, "\u{20F0}"), (.multistar, "\u{0359}\u{20F0}"),
            (.capped, "\u{1DCD}"), (.parens, "\u{1ABE}"),
            (.boxed, "\u{20DE}"), (.roundedBox, "\u{20E2}"),
            (.circled, "\u{20DD}"), (.diamonded, "\u{20DF}"),
            (.disallowed, "\u{20E0}"), (.triangled, "\u{20E4}"),
            (.keycap, "\u{20E3}")
        ]

        #expect(CombiningEffect.allCases == expected.map(\.0))
        #expect(CombiningEffect.allCases.count == 31)
        for (effect, marks) in expected {
            #expect(effect.marks.unicodeScalars.map(\.value) == marks.unicodeScalars.map(\.value))
            #expect(
                UnicodeTransformer.applyCombiningEffect("A", effect: effect).unicodeScalars.map(\.value)
                    == ([Unicode.Scalar("A").value] + marks.unicodeScalars.map(\.value))
            )
        }
    }

    @Test("Fixed overlays append after complete extended graphemes")
    func graphemeSafeFixedEffects() {
        let input = "e\u{301}👩🏽‍💻"
        let output = UnicodeTransformer.applyCombiningEffect(input, effect: .overline)
        let expected = "e\u{301}\u{0305}👩🏽‍💻\u{0305}"

        #expect(output.unicodeScalars.map(\.value) == expected.unicodeScalars.map(\.value))
    }

    @Test("Zalgo count and placement are exact and seeded output is stable")
    func zalgoConfiguration() {
        let postfix = UnicodeTransformer.applyZalgo(
            "A B",
            count: 2,
            placement: .postfix,
            skipWhitespace: true,
            seed: 7
        )
        let postfixScalars = postfix.unicodeScalars.map(\.value)
        #expect(postfixScalars.count == 7)
        #expect(postfixScalars[0] == 0x41)
        #expect(postfixScalars[3] == 0x20)
        #expect(postfixScalars[4] == 0x42)

        let prefix = UnicodeTransformer.applyZalgo(
            "A",
            count: 2,
            placement: .prefix,
            skipWhitespace: false,
            seed: 7
        )
        #expect(prefix.unicodeScalars.count == 3)
        #expect(prefix.unicodeScalars.last?.value == 0x41)

        let both = UnicodeTransformer.applyZalgo(
            "A",
            count: 2,
            placement: .both,
            skipWhitespace: false,
            seed: 7
        )
        #expect(both.unicodeScalars.count == 5)
        #expect(Array(both.unicodeScalars)[2].value == 0x41)
        #expect(
            both == UnicodeTransformer.applyZalgo(
                "A",
                count: 2,
                placement: .both,
                skipWhitespace: false,
                seed: 7
            )
        )
    }

    @Test("Zalgo clamps the baseline range and preserves skipped whitespace")
    func zalgoBounds() {
        #expect(
            UnicodeTransformer.applyZalgo(
                "A",
                count: -1,
                placement: .both,
                skipWhitespace: false,
                seed: 1
            ) == "A"
        )
        #expect(
            UnicodeTransformer.applyZalgo(
                "A",
                count: 99,
                placement: .both,
                skipWhitespace: false,
                seed: 1
            ).unicodeScalars.count == 31
        )
        #expect(
            UnicodeTransformer.applyZalgo(
                " ",
                count: 3,
                placement: .both,
                skipWhitespace: true,
                seed: 1
            ) == " "
        )
    }
}
