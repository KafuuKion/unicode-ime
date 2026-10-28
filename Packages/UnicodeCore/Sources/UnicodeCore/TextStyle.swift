/// A Unicode text style available to the host app and keyboard.
public enum TextStyle: String, CaseIterable, Identifiable, Sendable {
    case circled
    case negativeCircled
    case fullwidth
    case mathBold
    case boldFraktur
    case boldItalic
    case boldScript
    case doubleStruck
    case monospace
    case sans
    case sansBold
    case sansBoldItalic
    case sansItalic
    case parenthesized
    case regionalIndicator
    case squared
    case negativeSquared
    case tag
    case acute
    case cjkThai
    case curvy1
    case curvy2
    case curvy3
    case fauxCyrillic
    case fauxEthiopic
    case mathFraktur
    case rockDots
    case smallCaps
    case stroked
    case `subscript`
    case superscript
    case inverted
    case invertedBackwards
    case reversed
    case reversedBackwards

    public var id: Self { self }

    /// Current catalog cards shared with the Web baseline. Fullwidth and Tag are
    /// transformation operations; their old enum cases remain for saved selections.
    public static let hostStyleGroups: [[TextStyle]] = [
        [.sans, .sansBold, .sansItalic, .sansBoldItalic, .mathBold, .boldItalic, .boldScript, .mathFraktur, .boldFraktur, .monospace],
        [.superscript, .subscript],
        [.smallCaps, .stroked, .doubleStruck, .inverted, .invertedBackwards, .reversed, .reversedBackwards],
        [.circled, .negativeCircled, .parenthesized, .regionalIndicator, .squared, .negativeSquared],
        [.acute, .cjkThai, .curvy1, .curvy2, .curvy3, .fauxCyrillic, .fauxEthiopic, .rockDots],
    ]

    public static let hostDisplayOrder: [TextStyle] = hostStyleGroups.flatMap { $0 }

    public var title: String {
        switch self {
        case .circled: "Circled"
        case .negativeCircled: "Negative Circled"
        case .fullwidth: "Fullwidth"
        case .mathBold: "Math Bold"
        case .boldFraktur: "Bold Fraktur"
        case .boldItalic: "Bold Italic"
        case .boldScript: "Bold Script"
        case .doubleStruck: "Double-Struck"
        case .monospace: "Monospace"
        case .sans: "Sans"
        case .sansBold: "Sans Bold"
        case .sansBoldItalic: "Sans Bold Italic"
        case .sansItalic: "Sans Italic"
        case .parenthesized: "Parenthesized"
        case .regionalIndicator: "Regional Indicator"
        case .squared: "Squared"
        case .negativeSquared: "Negative Squared"
        case .tag: "Tag (Invisible)"
        case .acute: "Acute"
        case .cjkThai: "CJK+Thai"
        case .curvy1: "Curvy 1"
        case .curvy2: "Curvy 2"
        case .curvy3: "Curvy 3"
        case .fauxCyrillic: "Faux Cyrillic"
        case .fauxEthiopic: "Faux Ethiopic"
        case .mathFraktur: "Math Fraktur"
        case .rockDots: "Rock Dots"
        case .smallCaps: "Small Caps"
        case .stroked: "Stroked"
        case .subscript: "Subscript"
        case .superscript: "Superscript"
        case .inverted: "Inverted"
        case .invertedBackwards: "Inverted Backwards"
        case .reversed: "Reversed"
        case .reversedBackwards: "Reversed Backwards"
        }
    }

    public var isInvisibleOutput: Bool {
        self == .tag
    }

    var mappingStyle: TextStyle {
        switch self {
        case .invertedBackwards: .inverted
        case .reversedBackwards: .reversed
        default: self
        }
    }

    var reordersGraphemes: Bool {
        self == .invertedBackwards || self == .reversedBackwards
    }

    func replacement(for scalar: Unicode.Scalar) -> Unicode.Scalar? {
        TextStyleMappings.replacement(for: scalar, style: mappingStyle)
    }
}
