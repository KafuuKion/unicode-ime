import Foundation

internal enum InterleaveConverter {
    static func transform(
        _ input: String,
        separator: String,
        position: InterleavePosition
    ) -> String {
        switch position {
        case .betweenAll:
            return input.map(String.init).joined(separator: separator)
        case .replaceWhitespace:
            return input.reduce(into: "") { result, character in
                result.append(contentsOf: character.isWhitespace ? separator : String(character))
            }
        case .wordBoundaries:
            return insertAtWordBoundaries(input, separator: separator)
        case .replaceHyphenMinus:
            return input.replacingOccurrences(of: "-", with: separator)
        case .removeExisting:
            if separator.isEmpty {
                return input.filter { !$0.isWhitespace }
            }
            return input.replacingOccurrences(of: separator, with: "")
        }
    }

    private static func insertAtWordBoundaries(_ input: String, separator: String) -> String {
        guard !separator.isEmpty else { return input }
        let characters = Array(input)
        guard let first = characters.first else { return "" }

        var result = String(first)
        for index in characters.indices.dropFirst() {
            let previous = characters[characters.index(before: index)]
            let current = characters[index]
            if isWordLike(previous) != isWordLike(current) {
                result.append(contentsOf: separator)
            }
            result.append(current)
        }
        return result
    }

    private static func isWordLike(_ character: Character) -> Bool {
        character.isLetter || character.isNumber || character == "_"
    }
}
