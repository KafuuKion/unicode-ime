import Testing
@testable import UnicodeCore

struct FractionTransformerTests {
    @Test("Fraction catalog contains all five approved outputs")
    func completeCatalog() {
        #expect(FractionStyle.allCases == [
            .superSubscript,
            .plainSlash,
            .numerator,
            .denominator,
            .vulgar
        ])
        #expect(FractionStyle.allCases.map(\.title) == [
            "Super/Subscript Fraction",
            "Spaced Plain Slash",
            "Numerator Only",
            "Denominator Only",
            "Vulgar Fraction"
        ])
    }

    @Test("Fraction styles preserve signs and multi-digit components")
    func componentStyles() {
        let input = " -12 / 34 "

        #expect(UnicodeTransformer.transformFraction(input, style: .superSubscript) == "⁻¹²⁄₃₄")
        #expect(UnicodeTransformer.transformFraction(input, style: .plainSlash) == "-12 / 34")
        #expect(UnicodeTransformer.transformFraction(input, style: .numerator) == "⁻¹²")
        #expect(UnicodeTransformer.transformFraction(input, style: .denominator) == "₃₄")
    }

    @Test("Every complete precomposed vulgar fraction is mapped exactly")
    func vulgarFractions() {
        let fixtures = [
            "0/3": "↉",
            "1/2": "½", "1/3": "⅓", "2/3": "⅔",
            "1/4": "¼", "3/4": "¾",
            "1/5": "⅕", "2/5": "⅖", "3/5": "⅗", "4/5": "⅘",
            "1/6": "⅙", "5/6": "⅚",
            "1/7": "⅐", "1/8": "⅛", "3/8": "⅜", "5/8": "⅝", "7/8": "⅞",
            "1/9": "⅑", "1/10": "⅒"
        ]

        for (input, expected) in fixtures {
            #expect(UnicodeTransformer.transformFraction(input, style: .vulgar) == expected)
        }
    }

    @Test("Fractions do not reduce or rewrite unsupported input")
    func preservesUnsupportedInput() {
        #expect(UnicodeTransformer.transformFraction("2/4", style: .vulgar) == "2/4")
        #expect(UnicodeTransformer.transformFraction("one/two", style: .superSubscript) == "one/two")
        #expect(UnicodeTransformer.transformFraction("1/2/3", style: .plainSlash) == "1/2/3")
        #expect(UnicodeTransformer.transformFraction("漢字", style: .numerator) == "漢字")
        #expect(UnicodeTransformer.transformFraction("", style: .denominator).isEmpty)
    }
}
