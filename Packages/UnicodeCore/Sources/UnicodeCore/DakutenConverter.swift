/// A combining Kana voicing mark that can be appended to selected graphemes.
public enum KanaCombiningMark: Hashable, CaseIterable, Identifiable, Sendable {
    case dakuten
    case handakuten

    public var id: Self { self }

    public var title: String {
        switch self {
        case .dakuten: "Dakuten"
        case .handakuten: "Handakuten"
        }
    }

    internal var scalar: Unicode.Scalar {
        switch self {
        case .dakuten: "\u{3099}"
        case .handakuten: "\u{309A}"
        }
    }
}

/// A category of complete graphemes eligible for a Kana combining mark.
public enum DakutenCategory: Hashable, CaseIterable, Identifiable, Sendable {
    case lettersKanaHanNumbers
    case punctuationAndSymbols
    case emoji
    case whitespace

    public var id: Self { self }

    public var title: String {
        switch self {
        case .lettersKanaHanNumbers: "Letters, Kana, Han, and Numbers"
        case .punctuationAndSymbols: "Punctuation and Symbols"
        case .emoji: "Emoji"
        case .whitespace: "Whitespace"
        }
    }
}

internal enum DakutenConverter {
    static let defaultCategories: Set<DakutenCategory> = [
        .lettersKanaHanNumbers,
        .punctuationAndSymbols,
        .emoji,
    ]

    static func convert(
        _ input: String,
        mark: KanaCombiningMark,
        categories: Set<DakutenCategory> = defaultCategories
    ) -> String {
        var result = ""
        result.reserveCapacity(input.utf8.count)

        for character in input {
            result.append(character)
            if categories.contains(category(of: character)) {
                result.unicodeScalars.append(mark.scalar)
            }
        }

        return result
    }

    private static func category(of character: Character) -> DakutenCategory {
        if character.isWhitespace {
            return .whitespace
        }
        if isEmoji(character) {
            return .emoji
        }
        if character.isPunctuation || character.isSymbol {
            return .punctuationAndSymbols
        }
        return .lettersKanaHanNumbers
    }

    private static func isEmoji(_ character: Character) -> Bool {
        let scalars = character.unicodeScalars

        if scalars.contains(where: { $0.properties.isEmojiPresentation }) {
            return true
        }

        if scalars.contains("\u{200D}")
            && scalars.contains(where: { $0.properties.isEmoji }) {
            return true
        }

        if scalars.contains("\u{FE0F}")
            && scalars.contains(where: { $0.properties.isEmoji }) {
            return true
        }

        if scalars.contains("\u{20E3}") {
            return true
        }

        return scalars.count >= 2 && scalars.allSatisfy {
            (0x1F1E6...0x1F1FF).contains($0.value)
        }
    }
}
