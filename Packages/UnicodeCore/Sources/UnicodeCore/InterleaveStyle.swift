/// Where an interleave character or custom string is applied.
public enum InterleavePosition: String, CaseIterable, Identifiable, Sendable {
    case betweenAll
    case replaceWhitespace
    case wordBoundaries
    case replaceHyphenMinus
    case removeExisting

    public var id: Self { self }

    public var title: String {
        switch self {
        case .betweenAll: "Between All Graphemes"
        case .replaceWhitespace: "Replace Existing Whitespace"
        case .wordBoundaries: "At Word Boundaries"
        case .replaceHyphenMinus: "Replace ASCII Hyphens"
        case .removeExisting: "Remove Existing Characters"
        }
    }
}

/// Complete Unicode Toys interleave character catalog in source order.
public enum InterleaveCharacter: String, CaseIterable, Identifiable, Sendable {
    case none
    case lineFeed = "lf"
    case verticalTab = "vtab"
    case formFeed = "ff"
    case ideographicSpace = "ideograph"
    case carriageReturn = "cr"
    case nextLine = "nel"
    case noBreakSpace = "nbsp"
    case space
    case enQuad = "nquad"
    case emQuad = "mquad"
    case enSpace = "em"
    case emSpace = "en"
    case threePerEmSpace = "em3"
    case fourPerEmSpace = "em4"
    case sixPerEmSpace = "em6"
    case figureSpace = "figure"
    case punctuationSpace = "punct"
    case thinSpace = "thin"
    case hairSpace = "hair"
    case zeroWidthSpace = "zws"
    case zeroWidthNonJoiner = "zwnj"
    case zeroWidthJoiner = "zwj"
    case lineSeparator = "line"
    case paragraphSeparator = "para"
    case narrowNoBreakSpace = "nnbsp"
    case mediumMathematicalSpace = "math"
    case wordJoiner = "wj"
    case characterTabulation = "tab"
    case brailleBlank = "braille"
    case oghamSpaceMark = "ogham"
    case mongolianVowelSeparator = "mongolian"
    case tagSpace = "tag"
    case heavyMinus = "heavy-minus"
    case twoEmDash = "2em-dash"
    case threeEmDash = "3em-dash"
    case dashWithLeftUpturn = "left-upturn-dash"
    case waveDash = "wave-dash"
    case wavyDash = "wavy-dash"
    case hyphenMinus = "hyphen-minus"
    case verticalEmDash = "vertical-em-dash"
    case verticalEnDash = "vertical-en-dash"
    case dashedOverline = "dash-overline"
    case dashedLowLine = "dash-lowline"
    case smallEmDash = "small-em-dash"
    case smallHyphenMinus = "small-hyphen-minus"
    case fullwidthHyphenMinus = "fw-hyphen-minus"
    case figureDash = "figure-dash"
    case enDash = "en-dash"
    case emDash = "em-dash"
    case swungDash = "swung-dash"
    case minusSign = "minus-sign"
    case circledDash = "circle-dash"
    case tagHyphenMinus = "tag-hyphen-minus"
    case ocrDash = "ocr-dash"
    case custom

    public var id: Self { self }

    public var title: String {
        switch self {
        case .none: "None"
        case .lineFeed: "Line Feed"
        case .verticalTab: "Vertical Tab"
        case .formFeed: "Form Feed"
        case .ideographicSpace: "Ideographic Space"
        case .carriageReturn: "Carriage Return"
        case .nextLine: "Next Line"
        case .noBreakSpace: "No-Break Space"
        case .space: "Space"
        case .enQuad: "En Quad"
        case .emQuad: "Em Quad"
        case .enSpace: "En Space"
        case .emSpace: "Em Space"
        case .threePerEmSpace: "Three-Per-Em Space"
        case .fourPerEmSpace: "Four-Per-Em Space"
        case .sixPerEmSpace: "Six-Per-Em Space"
        case .figureSpace: "Figure Space"
        case .punctuationSpace: "Punctuation Space"
        case .thinSpace: "Thin Space"
        case .hairSpace: "Hair Space"
        case .zeroWidthSpace: "Zero Width Space"
        case .zeroWidthNonJoiner: "Zero Width Non-Joiner"
        case .zeroWidthJoiner: "Zero Width Joiner"
        case .lineSeparator: "Line Separator"
        case .paragraphSeparator: "Paragraph Separator"
        case .narrowNoBreakSpace: "Narrow No-Break Space"
        case .mediumMathematicalSpace: "Medium Mathematical Space"
        case .wordJoiner: "Word Joiner"
        case .characterTabulation: "Character Tabulation"
        case .brailleBlank: "Braille Pattern Blank"
        case .oghamSpaceMark: "Ogham Space Mark"
        case .mongolianVowelSeparator: "Mongolian Vowel Separator"
        case .tagSpace: "Tag Space"
        case .heavyMinus: "Heavy Minus Sign"
        case .twoEmDash: "Two-Em Dash"
        case .threeEmDash: "Three-Em Dash"
        case .dashWithLeftUpturn: "Dash with Left Upturn"
        case .waveDash: "Wave Dash"
        case .wavyDash: "Wavy Dash"
        case .hyphenMinus: "Hyphen-Minus"
        case .verticalEmDash: "Vertical Em Dash"
        case .verticalEnDash: "Vertical En Dash"
        case .dashedOverline: "Dashed Overline"
        case .dashedLowLine: "Dashed Low Line"
        case .smallEmDash: "Small Em Dash"
        case .smallHyphenMinus: "Small Hyphen-Minus"
        case .fullwidthHyphenMinus: "Fullwidth Hyphen-Minus"
        case .figureDash: "Figure Dash"
        case .enDash: "En Dash"
        case .emDash: "Em Dash"
        case .swungDash: "Swung Dash"
        case .minusSign: "Minus Sign"
        case .circledDash: "Circled Dash"
        case .tagHyphenMinus: "Tag Hyphen-Minus"
        case .ocrDash: "OCR Dash"
        case .custom: "Custom"
        }
    }

    public var displaySymbol: String {
        switch self {
        case .none:
            return "∅"
        case .custom:
            return "…"
        case .lineFeed, .verticalTab, .formFeed, .carriageReturn, .nextLine,
             .zeroWidthSpace, .zeroWidthNonJoiner, .zeroWidthJoiner,
             .lineSeparator, .paragraphSeparator, .wordJoiner,
             .characterTabulation, .mongolianVowelSeparator, .tagSpace,
             .tagHyphenMinus:
            return value?.unicodeScalars
                .map {
                    let hex = String($0.value, radix: 16, uppercase: true)
                    return "U+" + String(repeating: "0", count: max(0, 4 - hex.count)) + hex
                }
                .joined(separator: " ") ?? ""
        default:
            guard let value else { return "" }
            if value.unicodeScalars.allSatisfy({ $0.properties.isWhitespace }) {
                return "⟦\(value)⟧"
            }
            return value
        }
    }

    internal var value: String? {
        switch self {
        case .none: ""
        case .lineFeed: "\u{000A}"
        case .verticalTab: "\u{000B}"
        case .formFeed: "\u{000C}"
        case .ideographicSpace: "\u{3000}"
        case .carriageReturn: "\u{000D}"
        case .nextLine: "\u{0085}"
        case .noBreakSpace: "\u{00A0}"
        case .space: " "
        case .enQuad: "\u{2000}"
        case .emQuad: "\u{2001}"
        case .enSpace: "\u{2002}"
        case .emSpace: "\u{2003}"
        case .threePerEmSpace: "\u{2004}"
        case .fourPerEmSpace: "\u{2005}"
        case .sixPerEmSpace: "\u{2006}"
        case .figureSpace: "\u{2007}"
        case .punctuationSpace: "\u{2008}"
        case .thinSpace: "\u{2009}"
        case .hairSpace: "\u{200A}"
        case .zeroWidthSpace: "\u{200B}"
        case .zeroWidthNonJoiner: "\u{200C}"
        case .zeroWidthJoiner: "\u{200D}"
        case .lineSeparator: "\u{2028}"
        case .paragraphSeparator: "\u{2029}"
        case .narrowNoBreakSpace: "\u{202F}"
        case .mediumMathematicalSpace: "\u{205F}"
        case .wordJoiner: "\u{2060}"
        case .characterTabulation: "\u{0009}"
        case .brailleBlank: "\u{2800}"
        case .oghamSpaceMark: "\u{1680}"
        case .mongolianVowelSeparator: "\u{180E}"
        case .tagSpace: "\u{E0020}"
        case .heavyMinus: "\u{2796}"
        case .twoEmDash: "\u{2E3A}"
        case .threeEmDash: "\u{2E3B}"
        case .dashWithLeftUpturn: "\u{2E43}"
        case .waveDash: "\u{301C}"
        case .wavyDash: "\u{3030}"
        case .hyphenMinus: "-"
        case .verticalEmDash: "\u{FE31}"
        case .verticalEnDash: "\u{FE32}"
        case .dashedOverline: "\u{FE49}"
        case .dashedLowLine: "\u{FE4D}"
        case .smallEmDash: "\u{FE58}"
        case .smallHyphenMinus: "\u{FE63}"
        case .fullwidthHyphenMinus: "\u{FF0D}"
        case .figureDash: "\u{2012}"
        case .enDash: "\u{2013}"
        case .emDash: "\u{2014}"
        case .swungDash: "\u{2053}"
        case .minusSign: "\u{2212}"
        case .circledDash: "\u{229D}"
        case .tagHyphenMinus: "\u{E002D}"
        case .ocrDash: "\u{2448}"
        case .custom: nil
        }
    }
}
