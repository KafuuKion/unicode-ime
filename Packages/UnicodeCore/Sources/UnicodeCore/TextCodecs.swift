import Foundation

public enum TextCodecError: Error, Equatable, Sendable {
    case invalidBase64
    case invalidUTF8
    case invalidEmoji
    case invalidEmojiPayload
    case invalidHex
    case invalidBinary
    case invalidJSON
    case unrepresentableText
    case invalidBytes
}

public extension UnicodeTransformer {
    /// Escapes JSON string content using the same forms as JSON.stringify.
    static func encodeJSONString(_ input: String, quoted: Bool = true) -> String {
        var output = quoted ? "\"" : ""
        let hexDigits = Array("0123456789abcdef".unicodeScalars)
        for scalar in input.unicodeScalars {
            switch scalar.value {
            case 0x22: output += "\\\""
            case 0x5C: output += "\\\\"
            case 0x08: output += "\\b"
            case 0x0C: output += "\\f"
            case 0x0A: output += "\\n"
            case 0x0D: output += "\\r"
            case 0x09: output += "\\t"
            case 0x00...0x1F:
                output += "\\u00"
                output.unicodeScalars.append(hexDigits[Int(scalar.value >> 4)])
                output.unicodeScalars.append(hexDigits[Int(scalar.value & 0x0F)])
            default:
                output.unicodeScalars.append(scalar)
            }
        }
        if quoted { output += "\"" }
        return output
    }

    /// Accepts a complete quoted JSON string or its unquoted string content.
    static func decodeJSONString(_ input: String) throws -> String {
        let trimmed = input.trimmingCharacters(in: jsonOuterWhitespace)
        let json = trimmed.utf8.first == 0x22 ? trimmed : "\"" + input + "\""
        do {
            return try JSONDecoder().decode(String.self, from: Data(json.utf8))
        } catch {
            throw TextCodecError.invalidJSON
        }
    }

    /// Encodes UTF-8 as padded Base64 or unpadded Base64url.
    static func encodeBase64(_ input: String, urlSafe: Bool = false) -> String {
        let encoded = Data(input.utf8).base64EncodedString()
        guard urlSafe else { return encoded }
        return encoded.replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    /// Decodes canonical Base64 or Base64url, allowing ASCII whitespace and omitted padding.
    static func decodeBase64(_ input: String) throws -> String {
        var normalized = Data()
        var paddingCount = 0
        var usesStandardAlphabet = false
        var usesURLAlphabet = false

        for byte in input.utf8 {
            switch byte {
            case 0x09, 0x0A, 0x0D, 0x20:
                continue
            case 0x3D: // =
                paddingCount += 1
                guard paddingCount <= 2 else { throw TextCodecError.invalidBase64 }
                continue
            case 0x2B, 0x2F: // +, /
                usesStandardAlphabet = true
                normalized.append(byte)
            case 0x2D, 0x5F: // -, _
                usesURLAlphabet = true
                normalized.append(byte == 0x2D ? 0x2B : 0x2F)
            case 0x30...0x39, 0x41...0x5A, 0x61...0x7A:
                normalized.append(byte)
            default:
                throw TextCodecError.invalidBase64
            }
            guard paddingCount == 0, !(usesStandardAlphabet && usesURLAlphabet) else {
                throw TextCodecError.invalidBase64
            }
        }

        let remainder = normalized.count % 4
        let requiredPadding = (4 - remainder) % 4
        guard remainder != 1, paddingCount == 0 || paddingCount == requiredPadding else {
            throw TextCodecError.invalidBase64
        }
        normalized.append(contentsOf: repeatElement(0x3D, count: requiredPadding))

        // Re-encoding detects nonzero unused bits that some Base64 decoders accept.
        guard let bytes = Data(base64Encoded: normalized), bytes.base64EncodedData() == normalized else {
            throw TextCodecError.invalidBase64
        }
        return try decodeCodecUTF8(bytes)
    }

    /// Converts printable ASCII tag scalars to their original scalars.
    static func fromTagCharacters(_ input: String) -> String {
        var output = ""
        for scalar in input.unicodeScalars {
            if (0xE0020...0xE007E).contains(scalar.value) {
                output.unicodeScalars.append(Unicode.Scalar(scalar.value - 0xE0000)!)
            } else {
                output.unicodeScalars.append(scalar)
            }
        }
        return output
    }

    /// Accept only one unencoded emoji, including flag, keycap and joined sequences.
    static func isEmojiCarrier(_ input: String) -> Bool {
        isEmojiCarrier(input.unicodeScalars[...])
    }

    /// Appends one scalar per UTF-8 byte using the selected emoji payload convention.
    static func encodeEmoji(_ input: String, carrier: String, badApple: Bool = false) throws -> String {
        let bytes = input.utf8
        guard let first = bytes.first else { return "" }
        guard isEmojiCarrier(carrier) else { throw TextCodecError.invalidEmoji }

        var result = carrier
        if first == 0x0F, carrier.unicodeScalars.last != emojiPresentation {
            result.unicodeScalars.append(emojiPresentation)
        }
        let supplementaryOffset: UInt32 = badApple ? 0xE0100 : 0xE00F0
        for byte in bytes {
            let offset: UInt32 = byte < 16 ? 0xFE00 : supplementaryOffset
            result.unicodeScalars.append(Unicode.Scalar(offset + UInt32(byte))!)
        }
        return result
    }

    /// Reads UTF-8 text from a single emoji followed by trailing payload scalars.
    static func decodeEmoji(_ input: String, badApple: Bool = false) throws -> String {
        guard !input.isEmpty else { return "" }

        let scalars = input.unicodeScalars
        var payloadStart = scalars.endIndex
        while payloadStart != scalars.startIndex {
            let previous = scalars.index(before: payloadStart)
            let value = scalars[previous].value
            guard (0xFE00...0xFE0F).contains(value) || (0xE0100...0xE01FF).contains(value) else { break }
            payloadStart = previous
        }

        let carrier = scalars[..<payloadStart]
        guard isEmojiCarrier(carrier), let lastCarrierScalar = carrier.last else {
            throw TextCodecError.invalidEmoji
        }
        if payloadStart != scalars.endIndex, scalars[payloadStart] == emojiPresentation {
            let next = scalars.index(after: payloadStart)
            // A leading VS16 can belong to the carrier, or escape a leading payload byte 0x0F.
            guard isEmojiBase(lastCarrierScalar) || (next != scalars.endIndex && scalars[next] == emojiPresentation) else {
                throw TextCodecError.invalidEmojiPayload
            }
            payloadStart = next
        }
        guard payloadStart != scalars.endIndex else { throw TextCodecError.invalidEmojiPayload }

        let supplementaryRange: ClosedRange<UInt32> = badApple ? 0xE0110...0xE01FF : 0xE0100...0xE01EF
        let supplementaryOffset: UInt32 = badApple ? 0xE0100 : 0xE00F0
        var bytes: [UInt8] = []
        for scalar in scalars[payloadStart...] {
            switch scalar.value {
            case 0xFE00...0xFE0F:
                bytes.append(UInt8(scalar.value - 0xFE00))
            case supplementaryRange:
                bytes.append(UInt8(scalar.value - supplementaryOffset))
            default:
                throw TextCodecError.invalidEmojiPayload
            }
        }
        return try decodeCodecUTF8(bytes)
    }
}

private extension UnicodeTransformer {
    typealias ScalarSlice = String.UnicodeScalarView.SubSequence

    static let jsonOuterWhitespace = CharacterSet(charactersIn: " \n\r\t")

    static let emojiPresentation: Unicode.Scalar = "\u{FE0F}"
    static let emojiJoiner: Unicode.Scalar = "\u{200D}"
    static let subdivisionFlags: Set<String> = [
        "🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}", // England
        "🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}", // Scotland
        "🏴\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}", // Wales
    ]

    static func decodeCodecUTF8(_ bytes: some Collection<UInt8>) throws -> String {
        guard let decoded = String(bytes: bytes, encoding: .utf8) else { throw TextCodecError.invalidUTF8 }
        // Foundation can strip a leading BOM, which represents a literal scalar here.
        if bytes.starts(with: [0xEF, 0xBB, 0xBF]), decoded.utf8.count < bytes.count {
            return "\u{FEFF}" + decoded
        }
        return decoded
    }

    static func isEmojiCarrier(_ scalars: ScalarSlice) -> Bool {
        guard let first = scalars.first else { return false }
        let remainder = scalars.dropFirst()

        if isKeycapBase(first) {
            let enclosingKeycap: Unicode.Scalar = "\u{20E3}"
            return remainder.elementsEqual([enclosingKeycap])
                || remainder.elementsEqual([emojiPresentation, enclosingKeycap])
        }
        if isRegionalIndicator(first) {
            guard let second = remainder.first else { return false }
            return isRegionalIndicator(second) && remainder.dropFirst().isEmpty
        }
        if first.value == 0x1F3F4, let next = remainder.first, (0xE0020...0xE007F).contains(next.value) {
            return subdivisionFlags.contains(String(String.UnicodeScalarView(scalars)))
        }

        var component = scalars
        while let base = component.popFirst(), isEmojiBase(base) {
            if component.first == emojiPresentation { component.removeFirst() }
            if component.first?.properties.isEmojiModifier == true {
                guard base.properties.isEmojiModifierBase else { return false }
                component.removeFirst()
            }
            if component.isEmpty { return true }
            guard component.popFirst() == emojiJoiner else { return false }
        }
        return false
    }

    static func isEmojiBase(_ scalar: Unicode.Scalar) -> Bool {
        scalar.properties.isEmoji && !scalar.properties.isEmojiModifier
            && !isKeycapBase(scalar) && !isRegionalIndicator(scalar)
    }

    static func isKeycapBase(_ scalar: Unicode.Scalar) -> Bool {
        scalar.value == 0x23 || scalar.value == 0x2A || (0x30...0x39).contains(scalar.value)
    }

    static func isRegionalIndicator(_ scalar: Unicode.Scalar) -> Bool {
        (0x1F1E6...0x1F1FF).contains(scalar.value)
    }
}
