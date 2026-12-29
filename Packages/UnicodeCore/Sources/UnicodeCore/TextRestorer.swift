import Foundation

/// Automatic detection, removal of combining effects, or a known source style.
public enum RestoreSource: Hashable, Sendable {
    case auto
    case marks
    case style(TextStyle)
}

/// Reverses the catalog's scalar mappings without normalizing surrounding text.
public enum TextRestorer {
    private typealias Scalar = Unicode.Scalar
    private typealias Inverse = [Scalar: Scalar]
    private typealias Word = String.UnicodeScalarView.SubSequence

    /// Styles that borrow real letters need evidence from the entire word.
    private static let contextual: [TextStyle] = [
        .acute, .rockDots, .stroked, .cjkThai, .curvy1, .curvy2, .curvy3,
        .fauxCyrillic, .fauxEthiopic, .inverted, .reversed,
    ]

    private static let inverse: [TextStyle: Inverse] = {
        let capitals: Set<TextStyle> = [.squared, .negativeSquared, .negativeCircled, .regionalIndicator]
        var tables: [TextStyle: Inverse] = [:]
        for style in TextStyle.allCases {
            var table: Inverse = [:]
            for original in (0x20...0x7E).compactMap(Scalar.init) {
                let glyph = style.replacement(for: original) ?? original
                // Resolve case collisions using the alphabet displayed by this style.
                if table[glyph] == nil || glyph == original ||
                    (!capitals.contains(style) && (0x61...0x7A).contains(original.value)) {
                    table[glyph] = original
                }
            }
            tables[style] = table
        }
        return tables
    }()

    private static let automatic: Inverse = {
        var table: Inverse = [:]
        for style in TextStyle.allCases where TextStyle.hostDisplayOrder.contains(style)
            && !contextual.contains(style) && !style.reordersGraphemes {
            for (glyph, original) in inverse[style, default: [:]] where !glyph.isASCII {
                table[glyph] = original
            }
        }
        return table
    }()

    private static let decorations = Set(CombiningEffect.allCases.flatMap { $0.marks.unicodeScalars })
    private static let marks = decorations.union(CombiningEffectConverter.zalgoMarks)
    private static let letterlikeSymbols = Set("ℂℊℋℌℍℎℐℑℒℓℕℙℚℛℜℝℤℨℬℭℯℰℱℳℴ⓪".unicodeScalars)

    public static func restore(_ text: String, source: RestoreSource = .auto) -> String {
        switch source {
        case .marks:
            return removeMarks(text, force: true)
        case .style(let style):
            let table = inverse[style, default: [:]]
            var plain = ""
            plain.reserveCapacity(text.utf8.count)
            for scalar in text.unicodeScalars {
                plain.unicodeScalars.append(table[scalar] ?? scalar)
            }
            // Map first, then reverse whole graphemes, keeping emoji and accents together.
            return style.reordersGraphemes ? String(plain.reversed()) : plain
        case .auto:
            guard text.utf8.contains(where: { $0 >= 0x80 }) else { return text }
            let scalars = removeMarks(text, force: false).unicodeScalars
            var result = ""
            result.reserveCapacity(text.utf8.count)
            var start = scalars.startIndex
            for index in scalars.indices where isSeparator(scalars[index]) {
                appendWord(scalars[start..<index], to: &result)
                let separator = scalars[index]
                result.unicodeScalars.append(separator == "\u{3000}" ? " " : separator)
                start = scalars.index(after: index)
            }
            appendWord(scalars[start...], to: &result)
            return result
        }
    }

    private static func removeMarks(_ text: String, force: Bool) -> String {
        let scalars = text.unicodeScalars
        guard var start = scalars.firstIndex(where: isCombiningMark) else { return text }
        var result = ""
        result.reserveCapacity(text.utf8.count)
        result.unicodeScalars.append(contentsOf: scalars[..<start])
        while start < scalars.endIndex {
            let first = scalars[start]
            var end = scalars.index(after: start)
            guard isCombiningMark(first) else {
                result.unicodeScalars.append(first)
                start = end
                continue
            }
            while end < scalars.endIndex && isCombiningMark(scalars[end]) {
                scalars.formIndex(after: &end)
            }

            let keycap = first == "\u{20E3}" && start > scalars.startIndex &&
                keepKeycap(after: scalars[scalars.index(before: start)], force: force)
            let accent = !force && end == scalars.index(after: start) &&
                (!decorations.contains(first) || (0x0306...0x0308).contains(first.value))
            if keycap || accent {
                result.unicodeScalars.append(first)
                scalars.formIndex(after: &start)
            }
            for scalar in scalars[start..<end] where !marks.contains(scalar) {
                result.unicodeScalars.append(scalar)
            }
            start = end
        }
        return result
    }

    private static func keepKeycap(after base: Scalar, force: Bool) -> Bool {
        base == "\u{FE0F}" || (!force && "0123456789*#".unicodeScalars.contains(base))
    }

    private static func isCombiningMark(_ scalar: Scalar) -> Bool {
        switch scalar.value {
        case 0x0300...0x036F, 0x0489, 0x1ABE, 0x1DCD, 0x20D0...0x20FF: true
        default: false
        }
    }

    // Match ECMAScript whitespace, including BOM and excluding NEXT LINE.
    private static func isSeparator(_ scalar: Scalar) -> Bool {
        scalar == "\u{FEFF}" || (scalar != "\u{85}" && scalar.properties.isWhitespace)
    }

    private static func identify(_ word: Word) -> Inverse? {
        var letters: Set<Scalar> = []
        var styledCount = 0
        for scalar in word {
            switch scalar.properties.generalCategory {
            case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter:
                if !scalar.isASCII { styledCount += 1 }
                letters.insert(scalar)
            default: continue
            }
        }
        guard styledCount >= 2 else { return nil }
        for style in contextual {
            guard let table = inverse[style], letters.allSatisfy({ table[$0] != nil }) else { continue }
            if style == .cjkThai {
                func isHalfwidthKana(_ scalar: Scalar) -> Bool { (0xFF65...0xFF9F).contains(scalar.value) }
                guard word.contains(where: isHalfwidthKana), !letters.allSatisfy(isHalfwidthKana) else { continue }
            }
            return table
        }
        return nil
    }

    private static func appendWord(_ word: Word, to result: inout String) {
        guard !word.isEmpty else { return }
        guard word.contains(where: { !$0.isASCII }) else {
            result.unicodeScalars.append(contentsOf: word)
            return
        }
        let inferred = identify(word)
        var index = word.startIndex
        while index < word.endIndex {
            let scalar = word[index]
            var next = word.index(after: index)
            if (0x1F1E6...0x1F1FF).contains(scalar.value) {
                while next < word.endIndex && (0x1F1E6...0x1F1FF).contains(word[next].value) {
                    word.formIndex(after: &next)
                }
                let run = word[index..<next]
                if run.count == 2 {
                    result.unicodeScalars.append(contentsOf: run)
                } else {
                    for letter in run { result.unicodeScalars.append(automatic[letter] ?? letter) }
                }
            } else if next < word.endIndex && word[next] == "\u{FE0F}" {
                word.formIndex(after: &next)
                result.unicodeScalars.append(contentsOf: word[index..<next])
            } else if let plain = inferred?[scalar] ?? automatic[scalar] {
                result.unicodeScalars.append(plain)
            } else if !scalar.isASCII && isTypographic(scalar) {
                result.append(contentsOf: String(scalar).precomposedStringWithCompatibilityMapping)
            } else {
                result.unicodeScalars.append(scalar)
            }
            index = next
        }
    }

    // Restrict compatibility folding to typefaces, leaving units and ligatures intact.
    private static func isTypographic(_ scalar: Scalar) -> Bool {
        switch scalar.value {
        case 0x1D400...0x1D7FF, 0xFF01...0xFF5E: true
        default: letterlikeSymbols.contains(scalar)
        }
    }
}
