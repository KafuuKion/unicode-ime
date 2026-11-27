import Foundation

/// Explicit Unicode wide/narrow pairs. Compatibility normalization alone would also change
/// unrelated text, and would turn standalone voicing marks into combining marks.
internal enum WidthConverter {
    private static let dakuten: Unicode.Scalar = "\u{3099}"
    private static let handakuten: Unicode.Scalar = "\u{309A}"

    private static let pairs: [(Unicode.Scalar, Unicode.Scalar)] = {
        let runs: [(UInt32, UInt32, UInt32)] = [
            (0x0020, 0x3000, 1), (0x0021, 0xFF01, 94), (0x00A2, 0xFFE0, 2),
            (0x00A5, 0xFFE5, 1), (0x00A6, 0xFFE4, 1), (0x00AC, 0xFFE2, 1),
            (0x00AF, 0xFFE3, 1), (0x20A9, 0xFFE6, 1), (0x2985, 0xFF5F, 2),
            (0xFFA0, 0x3164, 1), (0xFFA1, 0x3131, 30), (0xFFC2, 0x314F, 6),
            (0xFFCA, 0x3155, 6), (0xFFD2, 0x315B, 6), (0xFFDA, 0x3161, 3),
            (0xFFE8, 0x2502, 1), (0xFFE9, 0x2190, 4), (0xFFED, 0x25A0, 1),
            (0xFFEE, 0x25CB, 1),
        ]
        var values: [(Unicode.Scalar, Unicode.Scalar)] = []
        for (narrow, wide, length) in runs {
            for offset in 0..<length {
                if let left = Unicode.Scalar(narrow + offset), let right = Unicode.Scalar(wide + offset) {
                    values.append((left, right))
                }
            }
        }
        let wideKana = "。「」、・ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン".unicodeScalars
        let narrowKana = "｡｢｣､･ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ".unicodeScalars
        values.append(contentsOf: zip(narrowKana, wideKana))
        values.append(("\u{FF9E}", "\u{309B}"))
        values.append(("\u{FF9F}", "\u{309C}"))
        return values
    }()

    private static let toNarrow = Dictionary(uniqueKeysWithValues: pairs.map { ($0.1, $0.0) })
    private static let toWide = Dictionary(uniqueKeysWithValues: pairs)
    private static let smallHiragana: [UInt32] = [0x1B132, 0x1B150, 0x1B151, 0x1B152]
    private static let smallKatakana: [UInt32] = [0x1B155, 0x1B164, 0x1B165, 0x1B166]

    static func halfwidth(_ input: String) -> String {
        var result = ""
        result.reserveCapacity(input.utf8.count)
        var afterKana = false
        for scalar in input.unicodeScalars {
            let replacement: String
            if afterKana, let mark = voicing(scalar) {
                replacement = String(mark)
            } else if let narrow = toNarrow[scalar] {
                replacement = String(narrow)
            } else {
                replacement = splitVoiced(scalar) ?? String(scalar)
            }
            result += replacement
            let scalars = replacement.unicodeScalars
            afterKana = scalars.count == 1 && scalars.first.map(isNarrowKana) == true
        }
        return result
    }

    static func fullwidth(_ input: String) -> String {
        convertKana(input, convert: { String(toWide[$0] ?? $0) }, joins: { scalar, _ in isNarrowKana(scalar) })
    }

    static func hiragana(_ input: String) -> String {
        func convert(_ scalar: Unicode.Scalar) -> String {
            hiraganaScalar(isNarrowKana(scalar) ? toWide[scalar] ?? scalar : scalar)
        }
        return convertKana(input, convert: convert, joins: changesScalar)
    }

    static func katakana(_ input: String) -> String {
        convertKana(input, convert: katakanaScalar, joins: changesScalar)
    }

    private static func changesScalar(_ scalar: Unicode.Scalar, _ replacement: String) -> Bool {
        !replacement.unicodeScalars.elementsEqual(CollectionOfOne(scalar))
    }

    private static func isNarrowKana(_ scalar: Unicode.Scalar) -> Bool {
        (0xFF66...0xFF9D).contains(scalar.value)
    }

    private static func voicing(_ scalar: Unicode.Scalar) -> Unicode.Scalar? {
        switch scalar.value {
        case 0xFF9E, 0x309B, 0x3099: dakuten
        case 0xFF9F, 0x309C, 0x309A: handakuten
        default: nil
        }
    }

    private static func splitVoiced(_ scalar: Unicode.Scalar) -> String? {
        guard (0x30A1...0x30FE).contains(scalar.value) else { return nil }
        let scalars = Array(String(scalar).decomposedStringWithCanonicalMapping.unicodeScalars)
        guard scalars.count >= 2, let narrow = toNarrow[scalars[0]],
              scalars[1] == dakuten || scalars[1] == handakuten else { return nil }
        return String(narrow) + String(scalars[1])
    }

    private static func convertKana(
        _ input: String,
        convert: (Unicode.Scalar) -> String,
        joins: (Unicode.Scalar, String) -> Bool
    ) -> String {
        let scalars = Array(input.unicodeScalars)
        var result = ""
        result.reserveCapacity(input.utf8.count)
        var index = 0
        while index < scalars.count {
            let scalar = scalars[index]
            let replacement = convert(scalar)
            if joins(scalar, replacement), index + 1 < scalars.count,
               let mark = voicing(scalars[index + 1]),
               isNarrowKana(scalar) || mark == scalars[index + 1] {
                result += (replacement + String(mark)).precomposedStringWithCanonicalMapping
                index += 2
            } else {
                result += replacement
                index += 1
            }
        }
        return result
    }

    private static func hiraganaScalar(_ scalar: Unicode.Scalar) -> String {
        let value = scalar.value
        if (0x30A1...0x30F6).contains(value) || value == 0x30FD || value == 0x30FE {
            return String(Unicode.Scalar(value - 0x60)!)
        }
        if (0x30F7...0x30FA).contains(value) {
            return String(Unicode.Scalar(value - 0x68)!) + String(dakuten)
        }
        if let index = smallKatakana.firstIndex(of: value) {
            return String(Unicode.Scalar(smallHiragana[index])!)
        }
        return String(scalar)
    }

    private static func katakanaScalar(_ scalar: Unicode.Scalar) -> String {
        let value = scalar.value
        if (0x3041...0x3096).contains(value) || value == 0x309D || value == 0x309E {
            return String(Unicode.Scalar(value + 0x60)!)
        }
        if let index = smallHiragana.firstIndex(of: value) {
            return String(Unicode.Scalar(smallKatakana[index])!)
        }
        return String(scalar)
    }
}
