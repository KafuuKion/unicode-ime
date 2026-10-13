/// Escape forms accepted while decoding Unicode scalar notation.
public enum UnicodeEscapeMode: String, CaseIterable, Identifiable, Sendable {
    case common
    case broad

    public var id: Self { self }

    public var title: String {
        switch self {
        case .common: "Common"
        case .broad: "Broad"
        }
    }
}

/// Available output formats for encoding Unicode scalars.
public enum UnicodeEscapeFormat: String, CaseIterable, Identifiable, Sendable {
    case utf16
    case swift
    case uPlus
    case htmlHex
    case htmlDecimal

    public var id: Self { self }

    public var title: String {
        switch self {
        case .utf16: "UTF-16"
        case .swift: "Swift"
        case .uPlus: "U+"
        case .htmlHex: "HTML Hexadecimal"
        case .htmlDecimal: "HTML Decimal"
        }
    }
}

/// A best-effort Unicode escape decode with any invalid candidates kept visible.
public struct UnicodeEscapeDecodingResult: Equatable, Sendable {
    public let output: String
    public let issues: [UnicodeConversionError]

    public init(output: String, issues: [UnicodeConversionError]) {
        self.output = output
        self.issues = issues
    }
}

/// Encodes and scans embedded Unicode scalar escape forms.
public enum UnicodeEscapeConverter {
    /// Escapes every Unicode scalar using the selected output format.
    public static func encode(_ input: String, format: UnicodeEscapeFormat) -> String {
        var output = ""

        for scalar in input.unicodeScalars {
            let value = scalar.value
            switch format {
            case .utf16:
                if value <= 0xFFFF {
                    output.append("\\u")
                    output.append(hex(value, minimumWidth: 4))
                } else {
                    let supplementary = value - 0x10000
                    let high = 0xD800 + (supplementary >> 10)
                    let low = 0xDC00 + (supplementary & 0x3FF)
                    output.append("\\u")
                    output.append(hex(high, minimumWidth: 4))
                    output.append("\\u")
                    output.append(hex(low, minimumWidth: 4))
                }
            case .swift:
                output.append("\\u{")
                output.append(hex(value))
                output.append("}")
            case .uPlus:
                output.append("U+")
                output.append(hex(value, minimumWidth: 4))
            case .htmlHex:
                output.append("&#x")
                output.append(hex(value))
                output.append(";")
            case .htmlDecimal:
                output.append("&#")
                output.append(String(value))
                output.append(";")
            }
        }

        return output
    }

    /// Decodes supported escape forms embedded in raw text and reports invalid candidates.
    public static func decode(
        _ input: String,
        mode: UnicodeEscapeMode = .common
    ) -> UnicodeEscapeDecodingResult {
        let scalars = Array(input.unicodeScalars)
        var output = ""
        output.reserveCapacity(input.utf8.count)
        var issues: [UnicodeConversionError] = []
        var index = 0

        while index < scalars.count {
            let parsed: ParsedEscape?

            if hasPrefix([0x5C, 0x75], in: scalars, at: index) {
                parsed = parseBackslashEscape(in: scalars, at: index, mode: mode)
            } else if mode == .broad,
                      hasPrefix([0x55, 0x2B], in: scalars, at: index) {
                parsed = parseUPlusEscape(in: scalars, at: index)
            } else if mode == .broad,
                      hasPrefix([0x26, 0x23], in: scalars, at: index) {
                parsed = parseHTMLEscape(in: scalars, at: index, mode: mode)
            } else {
                parsed = nil
            }

            guard let parsed else {
                output.unicodeScalars.append(scalars[index])
                index += 1
                continue
            }

            if let scalar = parsed.scalar {
                output.unicodeScalars.append(scalar)
            } else {
                append(scalars[index..<parsed.endIndex], to: &output)
                issues.append(.invalidUnicodeEscape(string(from: scalars[index..<parsed.endIndex])))
            }
            index = parsed.endIndex
        }

        return UnicodeEscapeDecodingResult(output: output, issues: issues)
    }

    private struct ParsedEscape {
        let endIndex: Int
        let scalar: Unicode.Scalar?
    }

    private static func parseBackslashEscape(
        in scalars: [Unicode.Scalar],
        at start: Int,
        mode: UnicodeEscapeMode
    ) -> ParsedEscape {
        if start + 2 < scalars.count, scalars[start + 2].value == 0x7B {
            return parseDelimitedEscape(
                in: scalars,
                contentStart: start + 3,
                terminator: 0x7D,
                radix: 16,
                mode: mode
            )
        }

        let expectedEnd = min(start + 6, scalars.count)
        var end = start + 2
        while end < expectedEnd, !isEscapeStart(in: scalars, at: end, mode: mode) {
            end += 1
        }
        guard end == start + 6,
              let firstUnit = integer(in: scalars[(start + 2)..<end], radix: 16) else {
            return ParsedEscape(endIndex: end, scalar: nil)
        }

        if (0xD800...0xDBFF).contains(firstUnit) {
            let secondStart = end
            let secondEnd = secondStart + 6
            guard secondEnd <= scalars.count,
                  hasPrefix([0x5C, 0x75], in: scalars, at: secondStart),
                  let secondUnit = integer(
                    in: scalars[(secondStart + 2)..<secondEnd],
                    radix: 16
                  ),
                  (0xDC00...0xDFFF).contains(secondUnit) else {
                return ParsedEscape(endIndex: end, scalar: nil)
            }

            let value = 0x10000 + ((firstUnit - 0xD800) << 10) + (secondUnit - 0xDC00)
            return ParsedEscape(endIndex: secondEnd, scalar: Unicode.Scalar(value))
        }

        guard !(0xDC00...0xDFFF).contains(firstUnit) else {
            return ParsedEscape(endIndex: end, scalar: nil)
        }

        return ParsedEscape(endIndex: end, scalar: Unicode.Scalar(firstUnit))
    }

    /// Scans each candidate once, without searching past the next supported escape.
    /// Unterminated candidates keep the existing prefix-plus-digits issue fragment.
    private static func parseDelimitedEscape(
        in scalars: [Unicode.Scalar],
        contentStart: Int,
        terminator: UInt32,
        radix: UInt32,
        mode: UnicodeEscapeMode
    ) -> ParsedEscape {
        var index = contentStart
        var digitEnd = contentStart
        while index < scalars.count {
            if scalars[index].value == terminator {
                let scalar = integer(in: scalars[contentStart..<index], radix: radix)
                    .flatMap { Unicode.Scalar($0) }
                return ParsedEscape(endIndex: index + 1, scalar: scalar)
            }
            if isEscapeStart(in: scalars, at: index, mode: mode) {
                break
            }
            if digitEnd == index,
               radix == 16 ? hexValue(of: scalars[index]) != nil : decimalValue(of: scalars[index]) != nil {
                digitEnd += 1
            }
            index += 1
        }
        return ParsedEscape(endIndex: digitEnd, scalar: nil)
    }

    private static func parseUPlusEscape(
        in scalars: [Unicode.Scalar],
        at start: Int
    ) -> ParsedEscape {
        var end = start + 2
        while end < scalars.count, hexValue(of: scalars[end]) != nil {
            end += 1
        }

        let digitCount = end - (start + 2)
        guard (4...6).contains(digitCount),
              let value = integer(in: scalars[(start + 2)..<end], radix: 16),
              let scalar = Unicode.Scalar(value) else {
            return ParsedEscape(endIndex: end, scalar: nil)
        }
        return ParsedEscape(endIndex: end, scalar: scalar)
    }

    private static func parseHTMLEscape(
        in scalars: [Unicode.Scalar],
        at start: Int,
        mode: UnicodeEscapeMode
    ) -> ParsedEscape {
        let isHex = start + 2 < scalars.count
            && (scalars[start + 2].value == 0x78 || scalars[start + 2].value == 0x58)
        let contentStart = start + (isHex ? 3 : 2)
        return parseDelimitedEscape(
            in: scalars,
            contentStart: contentStart,
            terminator: 0x3B,
            radix: isHex ? 16 : 10,
            mode: mode
        )
    }

    private static func isEscapeStart(
        in scalars: [Unicode.Scalar],
        at index: Int,
        mode: UnicodeEscapeMode
    ) -> Bool {
        guard index + 1 < scalars.count else { return false }
        let first = scalars[index].value
        let second = scalars[index + 1].value
        return first == 0x5C && second == 0x75
            || mode == .broad && (first == 0x55 && second == 0x2B || first == 0x26 && second == 0x23)
    }

    private static func hasPrefix(
        _ values: [UInt32],
        in scalars: [Unicode.Scalar],
        at start: Int
    ) -> Bool {
        guard start + values.count <= scalars.count else { return false }
        return values.indices.allSatisfy { scalars[start + $0].value == values[$0] }
    }

    private static func integer(
        in scalars: ArraySlice<Unicode.Scalar>,
        radix: UInt32
    ) -> UInt32? {
        guard !scalars.isEmpty else { return nil }
        var value: UInt32 = 0

        for scalar in scalars {
            let digit: UInt32?
            if radix == 16 {
                digit = hexValue(of: scalar).map(UInt32.init)
            } else {
                digit = decimalValue(of: scalar).map(UInt32.init)
            }

            guard let digit, value <= (0x10FFFF - digit) / radix else { return nil }
            value = value * radix + digit
        }

        return value
    }

    private static func hexValue(of scalar: Unicode.Scalar) -> UInt8? {
        switch scalar.value {
        case 0x30...0x39: UInt8(scalar.value - 0x30)
        case 0x41...0x46: UInt8(scalar.value - 0x41 + 10)
        case 0x61...0x66: UInt8(scalar.value - 0x61 + 10)
        default: nil
        }
    }

    private static func decimalValue(of scalar: Unicode.Scalar) -> UInt8? {
        guard (0x30...0x39).contains(scalar.value) else { return nil }
        return UInt8(scalar.value - 0x30)
    }

    private static func hex(_ value: UInt32, minimumWidth: Int = 0) -> String {
        let digits = String(value, radix: 16, uppercase: true)
        return String(repeating: "0", count: max(0, minimumWidth - digits.count)) + digits
    }

    private static func append(
        _ scalars: ArraySlice<Unicode.Scalar>,
        to output: inout String
    ) {
        for scalar in scalars {
            output.unicodeScalars.append(scalar)
        }
    }

    private static func string(from scalars: ArraySlice<Unicode.Scalar>) -> String {
        var result = ""
        append(scalars, to: &result)
        return result
    }
}
