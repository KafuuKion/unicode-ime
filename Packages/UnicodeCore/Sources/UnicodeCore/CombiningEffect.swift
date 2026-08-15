/// Placement of random Zalgo combining marks relative to each grapheme.
public enum ZalgoPlacement: String, CaseIterable, Identifiable, Sendable {
    case postfix
    case prefix
    case both

    public var id: Self { self }

    public var title: String {
        switch self {
        case .postfix: "Postfix"
        case .prefix: "Prefix"
        case .both: "Both"
        }
    }
}

/// Complete fixed combining-overlay catalog in Unicode Toys source order.
public enum CombiningEffect: String, CaseIterable, Identifiable, Sendable {
    case overline
    case doubleOverline
    case longCenter
    case shortCenter
    case shortUnderline
    case underline
    case verticalLine
    case doubleVertical
    case slash
    case backslash
    case doubleSlash
    case dot
    case manyDots
    case underDots
    case smileys
    case overXed
    case underXed
    case multiXed
    case starburst
    case understar
    case overstar
    case multistar
    case capped
    case parens
    case boxed
    case roundedBox
    case circled
    case diamonded
    case disallowed
    case triangled
    case keycap

    public var id: Self { self }

    public var title: String {
        switch self {
        case .overline: "Overline"
        case .doubleOverline: "Double Overline"
        case .longCenter: "Long Center"
        case .shortCenter: "Short Center"
        case .shortUnderline: "Short Underline"
        case .underline: "Underline"
        case .verticalLine: "Vertical Line"
        case .doubleVertical: "Double Vertical"
        case .slash: "Slash"
        case .backslash: "Backslash"
        case .doubleSlash: "Double Slash"
        case .dot: "Dot"
        case .manyDots: "Many Dots"
        case .underDots: "Under Dots"
        case .smileys: "Smileys"
        case .overXed: "Over Xed"
        case .underXed: "Under Xed"
        case .multiXed: "Multi Xed"
        case .starburst: "Starburst"
        case .understar: "Understar"
        case .overstar: "Overstar"
        case .multistar: "Multistar"
        case .capped: "Capped"
        case .parens: "Parens"
        case .boxed: "Boxed"
        case .roundedBox: "Rounded Box"
        case .circled: "Circled"
        case .diamonded: "Diamonded"
        case .disallowed: "Disallowed"
        case .triangled: "Triangled"
        case .keycap: "Keycap"
        }
    }

    /// A visible sample for picker labels, using a dotted circle as the combining base.
    public var displaySymbol: String {
        "◌\(marks)"
    }

    internal var marks: String {
        switch self {
        case .overline: "\u{0305}"
        case .doubleOverline: "\u{033F}"
        case .longCenter: "\u{0336}"
        case .shortCenter: "\u{0335}"
        case .shortUnderline: "\u{0320}"
        case .underline: "\u{0332}"
        case .verticalLine: "\u{20D2}"
        case .doubleVertical: "\u{20E6}"
        case .slash: "\u{0338}"
        case .backslash: "\u{20E5}"
        case .doubleSlash: "\u{20EB}"
        case .dot: "\u{0307}"
        case .manyDots: "\u{20DC}"
        case .underDots: "\u{20E8}"
        case .smileys: "\u{0306}\u{0308}"
        case .overXed: "\u{033D}"
        case .underXed: "\u{0353}"
        case .multiXed: "\u{0353}\u{033D}"
        case .starburst: "\u{0489}"
        case .understar: "\u{0359}"
        case .overstar: "\u{20F0}"
        case .multistar: "\u{0359}\u{20F0}"
        case .capped: "\u{1DCD}"
        case .parens: "\u{1ABE}"
        case .boxed: "\u{20DE}"
        case .roundedBox: "\u{20E2}"
        case .circled: "\u{20DD}"
        case .diamonded: "\u{20DF}"
        case .disallowed: "\u{20E0}"
        case .triangled: "\u{20E4}"
        case .keycap: "\u{20E3}"
        }
    }
}
