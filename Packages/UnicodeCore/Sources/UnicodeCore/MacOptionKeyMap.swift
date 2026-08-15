import Foundation

public enum DeadAccent: String, CaseIterable, Hashable, Sendable {
    case grave
    case acute
    case diaeresis
    case circumflex
    case tilde

    public var spacing: String {
        switch self {
        case .grave: "`"
        case .acute: "´"
        case .diaeresis: "¨"
        case .circumflex: "ˆ"
        case .tilde: "˜"
        }
    }

    private var combining: String {
        switch self {
        case .grave: "\u{0300}"
        case .acute: "\u{0301}"
        case .diaeresis: "\u{0308}"
        case .circumflex: "\u{0302}"
        case .tilde: "\u{0303}"
        }
    }

    public func compose(with mappedCharacter: String) -> String {
        guard mappedCharacter.count == 1,
              mappedCharacter.unicodeScalars.first?.properties.isAlphabetic == true else {
            return spacing + mappedCharacter
        }

        let candidate = (mappedCharacter + combining).precomposedStringWithCanonicalMapping
        return candidate.unicodeScalars.count == 1 ? candidate : spacing + mappedCharacter
    }
}

public enum OptionKeyOutput: Hashable, Sendable {
    case text(String)
    case dead(DeadAccent)
}

public enum MacOptionKeyMap {
    static let option: [String: OptionKeyOutput] = [
        "`": .dead(.grave), "1": .text("¡"), "2": .text("™"), "3": .text("£"),
        "4": .text("¢"), "5": .text("∞"), "6": .text("§"), "7": .text("¶"),
        "8": .text("•"), "9": .text("ª"), "0": .text("º"), "-": .text("–"),
        "=": .text("≠"), "q": .text("œ"), "w": .text("∑"), "e": .dead(.acute),
        "r": .text("®"), "t": .text("†"), "y": .text("¥"), "u": .dead(.diaeresis),
        "i": .dead(.circumflex), "o": .text("ø"), "p": .text("π"), "[": .text("“"),
        "]": .text("‘"), "\\": .text("«"), "a": .text("å"), "s": .text("ß"),
        "d": .text("∂"), "f": .text("ƒ"), "g": .text("©"), "h": .text("˙"),
        "j": .text("∆"), "k": .text("˚"), "l": .text("¬"), ";": .text("…"),
        "'": .text("æ"), "z": .text("Ω"), "x": .text("≈"), "c": .text("ç"),
        "v": .text("√"), "b": .text("∫"), "n": .dead(.tilde), "m": .text("µ"),
        ",": .text("≤"), ".": .text("≥"), "/": .text("÷")
    ]

    static let optionShift: [String: OptionKeyOutput] = [
        "`": .text("`"), "1": .text("⁄"), "2": .text("€"), "3": .text("‹"),
        "4": .text("›"), "5": .text("ﬁ"), "6": .text("ﬂ"), "7": .text("‡"),
        "8": .text("°"), "9": .text("·"), "0": .text("‚"), "-": .text("—"),
        "=": .text("±"), "q": .text("Œ"), "w": .text("„"), "e": .text("´"),
        "r": .text("‰"), "t": .text("ˇ"), "y": .text("Á"), "u": .text("¨"),
        "i": .text("ˆ"), "o": .text("Ø"), "p": .text("∏"), "[": .text("”"),
        "]": .text("’"), "\\": .text("»"), "a": .text("Å"), "s": .text("Í"),
        "d": .text("Î"), "f": .text("Ï"), "g": .text("˝"), "h": .text("Ó"),
        "j": .text("Ô"), "k": .text(""), "l": .text("Ò"), ";": .text("Ú"),
        "'": .text("Æ"), "z": .text("¸"), "x": .text("˛"), "c": .text("Ç"),
        "v": .text("◊"), "b": .text("ı"), "n": .text("˜"), "m": .text("Â"),
        ",": .text("¯"), ".": .text("˘"), "/": .text("¿")
    ]

    public static func output(for physicalKey: String, shifted: Bool) -> OptionKeyOutput {
        let key = physicalKey.lowercased()
        return (shifted ? optionShift : option)[key] ?? .text(shifted ? key.uppercased() : key)
    }
}
