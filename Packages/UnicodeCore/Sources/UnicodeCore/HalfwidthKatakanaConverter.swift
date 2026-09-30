import Foundation

internal enum HalfwidthKatakanaConverter {
    static func convert(_ input: String) -> String {
        var result = ""
        result.reserveCapacity(input.utf8.count)

        for character in input {
            let original = String(character)
            let decomposed = original.decomposedStringWithCanonicalMapping
            var replacement = ""

            for scalar in decomposed.unicodeScalars {
                guard let mapped = mappings[scalar] else {
                    replacement = ""
                    break
                }
                replacement.append(contentsOf: mapped)
            }

            result.append(contentsOf: replacement.isEmpty ? original : replacement)
        }

        return result
    }

    private static let mappings: [Unicode.Scalar: String] = {
        var map: [Unicode.Scalar: String] = [
        // Fullwidth punctuation and marks.
        "\u{3002}": "\u{FF61}",
        "\u{300C}": "\u{FF62}",
        "\u{300D}": "\u{FF63}",
        "\u{3001}": "\u{FF64}",
        "\u{30FB}": "\u{FF65}",
        "\u{30F2}": "\u{FF66}",
        "\u{30A1}": "\u{FF67}",
        "\u{30A3}": "\u{FF68}",
        "\u{30A5}": "\u{FF69}",
        "\u{30A7}": "\u{FF6A}",
        "\u{30A9}": "\u{FF6B}",
        "\u{30E3}": "\u{FF6C}",
        "\u{30E5}": "\u{FF6D}",
        "\u{30E7}": "\u{FF6E}",
        "\u{30C3}": "\u{FF6F}",
        "\u{30FC}": "\u{FF70}",

        // Fullwidth ordinary Katakana.
        "\u{30A2}": "\u{FF71}",
        "\u{30A4}": "\u{FF72}",
        "\u{30A6}": "\u{FF73}",
        "\u{30A8}": "\u{FF74}",
        "\u{30AA}": "\u{FF75}",
        "\u{30AB}": "\u{FF76}",
        "\u{30AD}": "\u{FF77}",
        "\u{30AF}": "\u{FF78}",
        "\u{30B1}": "\u{FF79}",
        "\u{30B3}": "\u{FF7A}",
        "\u{30B5}": "\u{FF7B}",
        "\u{30B7}": "\u{FF7C}",
        "\u{30B9}": "\u{FF7D}",
        "\u{30BB}": "\u{FF7E}",
        "\u{30BD}": "\u{FF7F}",
        "\u{30BF}": "\u{FF80}",
        "\u{30C1}": "\u{FF81}",
        "\u{30C4}": "\u{FF82}",
        "\u{30C6}": "\u{FF83}",
        "\u{30C8}": "\u{FF84}",
        "\u{30CA}": "\u{FF85}",
        "\u{30CB}": "\u{FF86}",
        "\u{30CC}": "\u{FF87}",
        "\u{30CD}": "\u{FF88}",
        "\u{30CE}": "\u{FF89}",
        "\u{30CF}": "\u{FF8A}",
        "\u{30D2}": "\u{FF8B}",
        "\u{30D5}": "\u{FF8C}",
        "\u{30D8}": "\u{FF8D}",
        "\u{30DB}": "\u{FF8E}",
        "\u{30DE}": "\u{FF8F}",
        "\u{30DF}": "\u{FF90}",
        "\u{30E0}": "\u{FF91}",
        "\u{30E1}": "\u{FF92}",
        "\u{30E2}": "\u{FF93}",
        "\u{30E4}": "\u{FF94}",
        "\u{30E6}": "\u{FF95}",
        "\u{30E8}": "\u{FF96}",
        "\u{30E9}": "\u{FF97}",
        "\u{30EA}": "\u{FF98}",
        "\u{30EB}": "\u{FF99}",
        "\u{30EC}": "\u{FF9A}",
        "\u{30ED}": "\u{FF9B}",
        "\u{30EF}": "\u{FF9C}",
        "\u{30F3}": "\u{FF9D}",

        // Existing halfwidth punctuation, Katakana, and bases.
        "\u{FF61}": "\u{FF61}",
        "\u{FF62}": "\u{FF62}",
        "\u{FF63}": "\u{FF63}",
        "\u{FF64}": "\u{FF64}",
        "\u{FF65}": "\u{FF65}",
        "\u{FF66}": "\u{FF66}",
        "\u{FF67}": "\u{FF67}",
        "\u{FF68}": "\u{FF68}",
        "\u{FF69}": "\u{FF69}",
        "\u{FF6A}": "\u{FF6A}",
        "\u{FF6B}": "\u{FF6B}",
        "\u{FF6C}": "\u{FF6C}",
        "\u{FF6D}": "\u{FF6D}",
        "\u{FF6E}": "\u{FF6E}",
        "\u{FF6F}": "\u{FF6F}",
        "\u{FF70}": "\u{FF70}",
        "\u{FF71}": "\u{FF71}",
        "\u{FF72}": "\u{FF72}",
        "\u{FF73}": "\u{FF73}",
        "\u{FF74}": "\u{FF74}",
        "\u{FF75}": "\u{FF75}",
        "\u{FF76}": "\u{FF76}",
        "\u{FF77}": "\u{FF77}",
        "\u{FF78}": "\u{FF78}",
        "\u{FF79}": "\u{FF79}",
        "\u{FF7A}": "\u{FF7A}",
        "\u{FF7B}": "\u{FF7B}",
        "\u{FF7C}": "\u{FF7C}",
        "\u{FF7D}": "\u{FF7D}",
        "\u{FF7E}": "\u{FF7E}",
        "\u{FF7F}": "\u{FF7F}",
        "\u{FF80}": "\u{FF80}",
        "\u{FF81}": "\u{FF81}",
        "\u{FF82}": "\u{FF82}",
        "\u{FF83}": "\u{FF83}",
        "\u{FF84}": "\u{FF84}",
        "\u{FF85}": "\u{FF85}",
        "\u{FF86}": "\u{FF86}",
        "\u{FF87}": "\u{FF87}",
        "\u{FF88}": "\u{FF88}",
        "\u{FF89}": "\u{FF89}",
        "\u{FF8A}": "\u{FF8A}",
        "\u{FF8B}": "\u{FF8B}",
        "\u{FF8C}": "\u{FF8C}",
        "\u{FF8D}": "\u{FF8D}",
        "\u{FF8E}": "\u{FF8E}",
        "\u{FF8F}": "\u{FF8F}",
        "\u{FF90}": "\u{FF90}",
        "\u{FF91}": "\u{FF91}",
        "\u{FF92}": "\u{FF92}",
        "\u{FF93}": "\u{FF93}",
        "\u{FF94}": "\u{FF94}",
        "\u{FF95}": "\u{FF95}",
        "\u{FF96}": "\u{FF96}",
        "\u{FF97}": "\u{FF97}",
        "\u{FF98}": "\u{FF98}",
        "\u{FF99}": "\u{FF99}",
        "\u{FF9A}": "\u{FF9A}",
        "\u{FF9B}": "\u{FF9B}",
        "\u{FF9C}": "\u{FF9C}",
        "\u{FF9D}": "\u{FF9D}",

        // Canonical and halfwidth spacing voicing marks.
        "\u{3099}": "\u{3099}",
        "\u{309A}": "\u{309A}",
        "\u{FF9E}": "\u{3099}",
        "\u{FF9F}": "\u{309A}",
    ]

    for codepoint in 0x3041...0x3096 {
        guard let hiragana = Unicode.Scalar(codepoint),
              let katakana = Unicode.Scalar(codepoint + 0x60) else { continue }
        map[hiragana] = map[katakana] ?? String(katakana)
    }

    return map
}()
}

