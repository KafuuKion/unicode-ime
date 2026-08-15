internal enum FractionConverter {
    private struct FractionParts {
        let numerator: String
        let denominator: String
    }

    private static let superscriptCharacters: [Character: Character] = [
        "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
        "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
        "+": "⁺", "-": "⁻"
    ]

    private static let subscriptCharacters: [Character: Character] = [
        "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
        "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
        "+": "₊", "-": "₋"
    ]

    private static let vulgarFractions: [String: String] = [
        "0/3": "↉",
        "1/2": "½", "1/3": "⅓", "2/3": "⅔",
        "1/4": "¼", "3/4": "¾",
        "1/5": "⅕", "2/5": "⅖", "3/5": "⅗", "4/5": "⅘",
        "1/6": "⅙", "5/6": "⅚",
        "1/7": "⅐", "1/8": "⅛", "3/8": "⅜", "5/8": "⅝", "7/8": "⅞",
        "1/9": "⅑", "1/10": "⅒"
    ]

    static func transform(_ input: String, style: FractionStyle) -> String {
        guard let parts = parse(input) else { return input }

        switch style {
        case .superSubscript:
            return map(parts.numerator, with: superscriptCharacters)
                + "⁄"
                + map(parts.denominator, with: subscriptCharacters)
        case .plainSlash:
            return "\(parts.numerator) / \(parts.denominator)"
        case .numerator:
            return map(parts.numerator, with: superscriptCharacters)
        case .denominator:
            return map(parts.denominator, with: subscriptCharacters)
        case .vulgar:
            return vulgarFractions["\(parts.numerator)/\(parts.denominator)"] ?? input
        }
    }

    private static func parse(_ input: String) -> FractionParts? {
        let trimmed = trim(input)
        let pieces = trimmed.split(separator: "/", omittingEmptySubsequences: false)
        guard pieces.count == 2 else { return nil }

        let numerator = trim(String(pieces[0]))
        let denominator = trim(String(pieces[1]))
        guard isSignedASCIIInteger(numerator), isSignedASCIIInteger(denominator) else {
            return nil
        }

        return FractionParts(numerator: numerator, denominator: denominator)
    }

    private static func isSignedASCIIInteger(_ text: String) -> Bool {
        let characters = Array(text)
        guard !characters.isEmpty else { return false }

        let digits: ArraySlice<Character>
        if characters[0] == "+" || characters[0] == "-" {
            guard characters.count > 1 else { return false }
            digits = characters.dropFirst()
        } else {
            digits = characters[...]
        }

        return digits.allSatisfy { character in
            guard character.unicodeScalars.count == 1,
                  let value = character.unicodeScalars.first?.value else {
                return false
            }
            return (0x30...0x39).contains(value)
        }
    }

    private static func map(_ text: String, with mapping: [Character: Character]) -> String {
        String(text.map { mapping[$0] ?? $0 })
    }

    private static func trim(_ text: String) -> String {
        String(text.drop(while: \Character.isWhitespace).reversed().drop(while: \Character.isWhitespace).reversed())
    }
}
