import Testing
@testable import UnicodeCore

struct InterleaveTransformerTests {
    @Test("Interleave catalog contains every baseline choice in source order")
    func completeCatalog() {
        let expected: [(InterleaveCharacter, String?)] = [
            (.none, ""),
            (.lineFeed, "\u{000A}"), (.verticalTab, "\u{000B}"),
            (.formFeed, "\u{000C}"), (.ideographicSpace, "\u{3000}"),
            (.carriageReturn, "\u{000D}"), (.nextLine, "\u{0085}"),
            (.noBreakSpace, "\u{00A0}"), (.space, " "),
            (.enQuad, "\u{2000}"), (.emQuad, "\u{2001}"),
            (.enSpace, "\u{2002}"), (.emSpace, "\u{2003}"),
            (.threePerEmSpace, "\u{2004}"), (.fourPerEmSpace, "\u{2005}"),
            (.sixPerEmSpace, "\u{2006}"), (.figureSpace, "\u{2007}"),
            (.punctuationSpace, "\u{2008}"), (.thinSpace, "\u{2009}"),
            (.hairSpace, "\u{200A}"), (.zeroWidthSpace, "\u{200B}"),
            (.zeroWidthNonJoiner, "\u{200C}"), (.zeroWidthJoiner, "\u{200D}"),
            (.lineSeparator, "\u{2028}"), (.paragraphSeparator, "\u{2029}"),
            (.narrowNoBreakSpace, "\u{202F}"), (.mediumMathematicalSpace, "\u{205F}"),
            (.wordJoiner, "\u{2060}"), (.characterTabulation, "\u{0009}"),
            (.brailleBlank, "\u{2800}"), (.oghamSpaceMark, "\u{1680}"),
            (.mongolianVowelSeparator, "\u{180E}"), (.tagSpace, "\u{E0020}"),
            (.heavyMinus, "\u{2796}"), (.twoEmDash, "\u{2E3A}"),
            (.threeEmDash, "\u{2E3B}"), (.dashWithLeftUpturn, "\u{2E43}"),
            (.waveDash, "\u{301C}"), (.wavyDash, "\u{3030}"),
            (.hyphenMinus, "-"), (.verticalEmDash, "\u{FE31}"),
            (.verticalEnDash, "\u{FE32}"), (.dashedOverline, "\u{FE49}"),
            (.dashedLowLine, "\u{FE4D}"), (.smallEmDash, "\u{FE58}"),
            (.smallHyphenMinus, "\u{FE63}"), (.fullwidthHyphenMinus, "\u{FF0D}"),
            (.figureDash, "\u{2012}"), (.enDash, "\u{2013}"),
            (.emDash, "\u{2014}"), (.swungDash, "\u{2053}"),
            (.minusSign, "\u{2212}"), (.circledDash, "\u{229D}"),
            (.tagHyphenMinus, "\u{E002D}"), (.ocrDash, "\u{2448}"),
            (.custom, nil)
        ]

        #expect(InterleaveCharacter.allCases == expected.map(\.0))
        #expect(InterleaveCharacter.allCases.count == 56)
        for (character, value) in expected {
            #expect(character.value == value)
        }
    }

    @Test("All five interleave positions have exact behavior")
    func positions() {
        #expect(
            UnicodeTransformer.interleave(
                "A👩🏽‍💻e\u{301}",
                character: .custom,
                custom: "|",
                position: .betweenAll
            ) == "A|👩🏽‍💻|e\u{301}"
        )
        #expect(
            UnicodeTransformer.interleave(
                "A \nB",
                character: .emDash,
                position: .replaceWhitespace
            ) == "A——B"
        )
        #expect(
            UnicodeTransformer.interleave(
                "https://qaz.wtf/",
                character: .fourPerEmSpace,
                position: .wordBoundaries
            ) == "https\u{2005}://\u{2005}qaz\u{2005}.\u{2005}wtf\u{2005}/"
        )
        #expect(
            UnicodeTransformer.interleave(
                "one-two-three",
                character: .emDash,
                position: .replaceHyphenMinus
            ) == "one—two—three"
        )
        #expect(
            UnicodeTransformer.interleave(
                "A B\nC",
                character: .none,
                position: .removeExisting
            ) == "ABC"
        )
        #expect(
            UnicodeTransformer.interleave(
                "A\u{2009}B\u{2009}C",
                character: .thinSpace,
                position: .removeExisting
            ) == "ABC"
        )
    }

    @Test("Empty and single-grapheme interleave input remains stable")
    func shortInput() {
        #expect(
            UnicodeTransformer.interleave(
                "",
                character: .space,
                position: .betweenAll
            ).isEmpty
        )
        #expect(
            UnicodeTransformer.interleave(
                "👩🏽‍💻",
                character: .emDash,
                position: .betweenAll
            ) == "👩🏽‍💻"
        )
    }
}
