internal enum BrailleCodec {
    private static let capitalSign: Character = "⠠"
    private static let gradeOneSign: Character = "⠰"
    private static let numberSign: Character = "⠼"

    private static let letterCells: [Character: Character] = [
        "a": "⠁", "b": "⠃", "c": "⠉", "d": "⠙", "e": "⠑",
        "f": "⠋", "g": "⠛", "h": "⠓", "i": "⠊", "j": "⠚",
        "k": "⠅", "l": "⠇", "m": "⠍", "n": "⠝", "o": "⠕",
        "p": "⠏", "q": "⠟", "r": "⠗", "s": "⠎", "t": "⠞",
        "u": "⠥", "v": "⠧", "w": "⠺", "x": "⠭", "y": "⠽",
        "z": "⠵"
    ]

    private static let lettersByCell: [Character: Character] = [
        "⠁": "a", "⠃": "b", "⠉": "c", "⠙": "d", "⠑": "e",
        "⠋": "f", "⠛": "g", "⠓": "h", "⠊": "i", "⠚": "j",
        "⠅": "k", "⠇": "l", "⠍": "m", "⠝": "n", "⠕": "o",
        "⠏": "p", "⠟": "q", "⠗": "r", "⠎": "s", "⠞": "t",
        "⠥": "u", "⠧": "v", "⠺": "w", "⠭": "x", "⠽": "y",
        "⠵": "z"
    ]

    private static let digitsByCell: [Character: Character] = [
        "⠁": "1", "⠃": "2", "⠉": "3", "⠙": "4", "⠑": "5",
        "⠋": "6", "⠛": "7", "⠓": "8", "⠊": "9", "⠚": "0"
    ]

    private static let digitCells: [Character: Character] = [
        "1": "⠁", "2": "⠃", "3": "⠉", "4": "⠙", "5": "⠑",
        "6": "⠋", "7": "⠛", "8": "⠓", "9": "⠊", "0": "⠚"
    ]

    private static let alphabeticWordsigns: [String: Character] = [
        "but": "⠃", "can": "⠉", "do": "⠙", "every": "⠑",
        "from": "⠋", "go": "⠛", "have": "⠓", "just": "⠚",
        "knowledge": "⠅", "like": "⠇", "more": "⠍", "not": "⠝",
        "people": "⠏", "quite": "⠟", "rather": "⠗", "so": "⠎",
        "that": "⠞", "us": "⠥", "very": "⠧", "will": "⠺",
        "it": "⠭", "you": "⠽", "as": "⠵"
    ]

    private static let alphabeticWordsignsByCell: [Character: String] = [
        "⠃": "but", "⠉": "can", "⠙": "do", "⠑": "every",
        "⠋": "from", "⠛": "go", "⠓": "have", "⠚": "just",
        "⠅": "knowledge", "⠇": "like", "⠍": "more", "⠝": "not",
        "⠏": "people", "⠟": "quite", "⠗": "rather", "⠎": "so",
        "⠞": "that", "⠥": "us", "⠧": "very", "⠺": "will",
        "⠭": "it", "⠽": "you", "⠵": "as"
    ]

    private static let encodableLowerWordsigns: [String: Character] = [
        "enough": "⠢", "in": "⠔", "was": "⠴"
    ]

    private static let lowerWordsignsByCell: [Character: String] = [
        "⠆": "be", "⠢": "enough", "⠶": "were", "⠦": "his",
        "⠔": "in", "⠴": "was"
    ]

    private static let strongContractions: [(text: String, cell: Character)] = [
        ("ing", "⠬"),
        ("and", "⠯"), ("for", "⠿"), ("of", "⠷"),
        ("the", "⠮"), ("with", "⠾"),
        ("ch", "⠡"), ("sh", "⠩"), ("th", "⠹"),
        ("wh", "⠱"), ("ed", "⠫"), ("er", "⠻"),
        ("ou", "⠳"), ("ow", "⠪"), ("st", "⠌"),
        ("ar", "⠜"), ("gh", "⠣")
    ]

    private static let strongContractionsByCell: [Character: String] = [
        "⠬": "ing", "⠯": "and", "⠿": "for", "⠷": "of",
        "⠮": "the", "⠾": "with", "⠡": "ch", "⠩": "sh",
        "⠹": "th", "⠱": "wh", "⠫": "ed", "⠻": "er",
        "⠳": "ou", "⠪": "ow", "⠌": "st", "⠜": "ar",
        "⠣": "gh"
    ]

    private static let punctuation: [Character: String] = [
        ",": "⠂", ";": "⠆", ":": "⠒", ".": "⠲",
        "!": "⠖", "?": "⠦", "'": "⠄", "-": "⠤", "\"": "⠶",
        "(": "⠐⠣", ")": "⠐⠜", "[": "⠨⠣", "]": "⠨⠜",
        "{": "⠸⠣", "}": "⠸⠜", "/": "⠸⠌", "\\": "⠸⠡",
        "*": "⠐⠔", "+": "⠐⠖", "=": "⠐⠶", "&": "⠈⠯",
        "@": "⠈⠁", "#": "⠸⠹", "$": "⠈⠙", "%": "⠨⠴",
        "_": "⠨⠤", "|": "⠸⠳", "~": "⠈⠔", "^": "⠈⠢",
        "<": "⠈⠣", ">": "⠈⠜"
    ]

    private static let punctuationByPair: [String: Character] = [
        "⠐⠣": "(", "⠐⠜": ")", "⠨⠣": "[", "⠨⠜": "]",
        "⠸⠣": "{", "⠸⠜": "}", "⠸⠌": "/", "⠸⠡": "\\",
        "⠐⠔": "*", "⠐⠖": "+", "⠐⠶": "=", "⠈⠯": "&",
        "⠈⠁": "@", "⠸⠹": "#", "⠈⠙": "$", "⠨⠴": "%",
        "⠨⠤": "_", "⠸⠳": "|", "⠈⠔": "~", "⠈⠢": "^",
        "⠈⠣": "<", "⠈⠜": ">"
    ]

    private static let unambiguousPunctuationByCell: [Character: Character] = [
        "⠂": ",", "⠒": ":", "⠲": ".", "⠖": "!",
        "⠄": "'", "⠤": "-"
    ]

    static func encode(_ input: String) -> String {
        let characters = Array(input)
        var result = ""
        result.reserveCapacity(input.utf8.count)
        var index = 0

        while index < characters.count {
            if isASCIILetter(characters[index]) {
                let start = index
                while index < characters.count, isASCIILetter(characters[index]) {
                    index += 1
                }
                let word = String(characters[start..<index])
                let followsDigit = start > 0 && isASCIIDigit(characters[start - 1])
                result.append(contentsOf: encodeWord(word, followsDigit: followsDigit))
                continue
            }

            if isASCIIDigit(characters[index]) {
                result.append(numberSign)
                while index < characters.count, let cell = digitCells[characters[index]] {
                    result.append(cell)
                    index += 1
                }
                continue
            }

            if let replacement = punctuation[characters[index]] {
                result.append(contentsOf: replacement)
            } else {
                result.append(characters[index])
            }
            index += 1
        }

        return result
    }

    static func decode(_ input: String) -> String {
        let characters = Array(input)
        var result = ""
        result.reserveCapacity(input.utf8.count)
        var index = 0
        var numericMode = false
        var gradeOneNext = false
        var capitalizeNext = false
        var capitalizeWord = false

        while index < characters.count {
            let cell = characters[index]

            if index + 1 < characters.count {
                let pair = String(characters[index...index + 1])
                if let mark = punctuationByPair[pair] {
                    result.append(mark)
                    resetModesAtBoundary(
                        numericMode: &numericMode,
                        gradeOneNext: &gradeOneNext,
                        capitalizeNext: &capitalizeNext,
                        capitalizeWord: &capitalizeWord
                    )
                    index += 2
                    continue
                }
            }

            if cell == numberSign {
                numericMode = true
                gradeOneNext = false
                index += 1
                continue
            }

            if cell == gradeOneSign {
                numericMode = false
                gradeOneNext = true
                index += 1
                continue
            }

            if cell == capitalSign {
                if index + 1 < characters.count, characters[index + 1] == capitalSign {
                    capitalizeWord = true
                    capitalizeNext = false
                    index += 2
                } else {
                    capitalizeNext = true
                    index += 1
                }
                continue
            }

            if numericMode {
                if let digit = digitsByCell[cell] {
                    result.append(digit)
                    index += 1
                    continue
                }
                numericMode = false
            }

            if gradeOneNext, let letter = lettersByCell[cell] {
                append(String(letter), to: &result, capitalizeNext: &capitalizeNext, capitalizeWord: capitalizeWord)
                gradeOneNext = false
                index += 1
                continue
            }

            if let contraction = strongContractionsByCell[cell] {
                append(contraction, to: &result, capitalizeNext: &capitalizeNext, capitalizeWord: capitalizeWord)
                gradeOneNext = false
                index += 1
                continue
            }

            // Only word cells use this decision. Each gap between word cells is
            // then scanned at most from its two ends.
            let standalone = isWordCell(cell) && isStandaloneCell(at: index, in: characters)
            if let contraction = lowerWordsignsByCell[cell], standalone {
                append(contraction, to: &result, capitalizeNext: &capitalizeNext, capitalizeWord: capitalizeWord)
                gradeOneNext = false
                index += 1
                continue
            }

            if cell == "⠢", !standalone {
                append("en", to: &result, capitalizeNext: &capitalizeNext, capitalizeWord: capitalizeWord)
                index += 1
                continue
            }

            if cell == "⠔", !standalone {
                append("in", to: &result, capitalizeNext: &capitalizeNext, capitalizeWord: capitalizeWord)
                index += 1
                continue
            }

            if let mark = ambiguousPunctuation(for: cell), !standalone {
                result.append(mark)
                resetModesAtBoundary(
                    numericMode: &numericMode,
                    gradeOneNext: &gradeOneNext,
                    capitalizeNext: &capitalizeNext,
                    capitalizeWord: &capitalizeWord
                )
                index += 1
                continue
            }

            if let letter = lettersByCell[cell] {
                let decoded: String
                if standalone, let wordsign = alphabeticWordsignsByCell[cell] {
                    decoded = wordsign
                } else {
                    decoded = String(letter)
                }
                append(decoded, to: &result, capitalizeNext: &capitalizeNext, capitalizeWord: capitalizeWord)
                gradeOneNext = false
                index += 1
                continue
            }

            if let mark = unambiguousPunctuationByCell[cell] {
                result.append(mark)
                resetModesAtBoundary(
                    numericMode: &numericMode,
                    gradeOneNext: &gradeOneNext,
                    capitalizeNext: &capitalizeNext,
                    capitalizeWord: &capitalizeWord
                )
                index += 1
                continue
            }

            result.append(cell)
            resetModesAtBoundary(
                numericMode: &numericMode,
                gradeOneNext: &gradeOneNext,
                capitalizeNext: &capitalizeNext,
                capitalizeWord: &capitalizeWord
            )
            index += 1
        }

        return result
    }

    private static func encodeWord(_ word: String, followsDigit: Bool) -> String {
        let characters = Array(word)
        let lowercase = word.lowercased()
        let allLowercase = characters.allSatisfy(isASCIILowercase)
        let allUppercase = characters.count > 1 && characters.allSatisfy(isASCIIUppercase)
        let titleCase = characters.first.map(isASCIIUppercase) == true
            && characters.dropFirst().allSatisfy(isASCIILowercase)
        let canContract = !followsDigit && (allLowercase || allUppercase || titleCase)

        var result = ""
        if followsDigit {
            result.append(gradeOneSign)
        }
        if allUppercase {
            result.append(capitalSign)
            result.append(capitalSign)
        } else if titleCase {
            result.append(capitalSign)
        }

        if canContract {
            if let cell = alphabeticWordsigns[lowercase] ?? encodableLowerWordsigns[lowercase] {
                result.append(cell)
                return result
            }

            if characters.count == 1,
               let letter = lowercase.first,
               alphabeticWordsignsByCell[letterCells[letter] ?? "⠀"] != nil {
                result.insert(gradeOneSign, at: result.startIndex)
            }

            let lowerCharacters = Array(lowercase)
            var index = 0
            while index < lowerCharacters.count {
                var matched = false
                for contraction in strongContractions {
                    if contraction.text == "ing", index == 0 {
                        continue
                    }
                    let contractionCharacters = Array(contraction.text)
                    guard index + contractionCharacters.count <= lowerCharacters.count else {
                        continue
                    }
                    if Array(lowerCharacters[index..<index + contractionCharacters.count]) == contractionCharacters {
                        result.append(contraction.cell)
                        index += contractionCharacters.count
                        matched = true
                        break
                    }
                }

                if !matched {
                    if let cell = letterCells[lowerCharacters[index]] {
                        result.append(cell)
                    }
                    index += 1
                }
            }
            return result
        }

        for character in characters {
            if isASCIIUppercase(character) {
                result.append(capitalSign)
            }
            let lowercaseCharacter = Character(String(character).lowercased())
            result.append(letterCells[lowercaseCharacter] ?? character)
        }
        return result
    }

    private static func append(
        _ text: String,
        to result: inout String,
        capitalizeNext: inout Bool,
        capitalizeWord: Bool
    ) {
        if capitalizeWord {
            result.append(contentsOf: text.uppercased())
            capitalizeNext = false
        } else if capitalizeNext, let first = text.first {
            result.append(contentsOf: String(first).uppercased())
            result.append(contentsOf: text.dropFirst())
            capitalizeNext = false
        } else {
            result.append(contentsOf: text)
        }
    }

    private static func ambiguousPunctuation(for cell: Character) -> Character? {
        switch cell {
        case "⠆": ";"
        case "⠦": "?"
        case "⠶": "\""
        default: nil
        }
    }

    private static func isStandaloneCell(at index: Int, in characters: [Character]) -> Bool {
        !hasWordCell(before: index, in: characters) && !hasWordCell(after: index, in: characters)
    }

    private static func hasWordCell(before index: Int, in characters: [Character]) -> Bool {
        guard index > 0 else { return false }
        var candidate = index - 1

        while true {
            let cell = characters[candidate]
            if cell.isWhitespace || !isSixDotBrailleCell(cell) {
                return false
            }
            if isWordCell(cell) {
                return true
            }
            guard candidate > 0 else { return false }
            candidate -= 1
        }
    }

    private static func hasWordCell(after index: Int, in characters: [Character]) -> Bool {
        var candidate = index + 1

        while candidate < characters.count {
            let cell = characters[candidate]
            if cell.isWhitespace || !isSixDotBrailleCell(cell) {
                return false
            }
            if isWordCell(cell) {
                return true
            }
            candidate += 1
        }
        return false
    }

    private static func isWordCell(_ cell: Character) -> Bool {
        lettersByCell[cell] != nil
            || strongContractionsByCell[cell] != nil
            || lowerWordsignsByCell[cell] != nil
    }

    private static func isSixDotBrailleCell(_ character: Character) -> Bool {
        guard character.unicodeScalars.count == 1,
              let value = character.unicodeScalars.first?.value else {
            return false
        }
        return (0x2800...0x283F).contains(value)
    }

    private static func resetModesAtBoundary(
        numericMode: inout Bool,
        gradeOneNext: inout Bool,
        capitalizeNext: inout Bool,
        capitalizeWord: inout Bool
    ) {
        numericMode = false
        gradeOneNext = false
        capitalizeNext = false
        capitalizeWord = false
    }

    private static func isASCIILetter(_ character: Character) -> Bool {
        isASCIILowercase(character) || isASCIIUppercase(character)
    }

    private static func isASCIILowercase(_ character: Character) -> Bool {
        guard let value = asciiValue(character) else { return false }
        return (0x61...0x7A).contains(value)
    }

    private static func isASCIIUppercase(_ character: Character) -> Bool {
        guard let value = asciiValue(character) else { return false }
        return (0x41...0x5A).contains(value)
    }

    private static func isASCIIDigit(_ character: Character) -> Bool {
        digitCells[character] != nil
    }

    private static func asciiValue(_ character: Character) -> UInt32? {
        guard character.unicodeScalars.count == 1, let scalar = character.unicodeScalars.first else {
            return nil
        }
        return scalar.value < 0x80 ? scalar.value : nil
    }
}
