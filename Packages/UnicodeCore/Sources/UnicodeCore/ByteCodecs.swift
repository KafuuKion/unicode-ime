import Foundation
#if canImport(Darwin)
import CoreFoundation
import Darwin
#elseif canImport(Glibc)
import Glibc
#endif

public enum TextCharset: String, CaseIterable, Sendable {
    case utf8, utf16LE, utf16BE, gbk, gb18030, big5, shiftJIS, eucKR, latin1, ascii

    public var title: String {
        switch self {
        case .utf8: "UTF-8"
        case .utf16LE: "UTF-16LE"
        case .utf16BE: "UTF-16BE"
        case .gbk: "GBK"
        case .gb18030: "GB18030"
        case .big5: "Big5"
        case .shiftJIS: "Shift_JIS"
        case .eucKR: "EUC-KR"
        case .latin1: "ISO-8859-1"
        case .ascii: "ASCII"
        }
    }
}

public enum ByteFormat: String, CaseIterable, Sendable {
    case hex, binary
}

public extension UnicodeTransformer {
    static func encodeBytes(_ input: String, charset: TextCharset, format: ByteFormat) throws -> String {
        format.render(try charset.encode(input))
    }

    /// Decodes source bytes to text, or transcodes them to the selected charset and byte format.
    static func decodeBytes(
        _ input: String,
        charset: TextCharset,
        format: ByteFormat,
        target: TextCharset? = nil,
        targetFormat: ByteFormat = .hex
    ) throws -> String {
        let text = try charset.decode(format.parse(input))
        guard let target else { return text }
        return try encodeBytes(text, charset: target, format: targetFormat)
    }

    static func convertBytes(_ input: String, from source: ByteFormat, to target: ByteFormat) throws -> String {
        target.render(try source.parse(input))
    }
}

private extension ByteFormat {
    var error: TextCodecError {
        self == .hex ? .invalidHex : .invalidBinary
    }

    static let hexDigits = Array("0123456789ABCDEF".utf8)

    func render(_ bytes: [UInt8]) -> String {
        let digitsPerByte = self == .hex ? 2 : 8
        var output: [UInt8] = []
        output.reserveCapacity(bytes.count * (digitsPerByte + 1))
        for byte in bytes {
            if !output.isEmpty { output.append(0x20) }
            switch self {
            case .hex:
                output.append(Self.hexDigits[Int(byte >> 4)])
                output.append(Self.hexDigits[Int(byte & 0x0F)])
            case .binary:
                for bit in (0..<8).reversed() {
                    output.append(0x30 + ((byte >> bit) & 1))
                }
            }
        }
        return String(decoding: output, as: UTF8.self)
    }

    func parse(_ input: String) throws -> [UInt8] {
        guard !input.isEmpty else { return [] }

        let bytes = Array(input.utf8)
        let digitsPerByte = self == .hex ? 2 : 8
        let radix: UInt8 = self == .hex ? 16 : 2
        var output: [UInt8] = []
        var index = 0
        var pendingComma = false

        while index < bytes.count {
            if Self.isWhitespace(bytes[index]) {
                index += 1
                continue
            }
            if bytes[index] == 0x2C {
                guard !output.isEmpty, !pendingComma else { throw error }
                pendingComma = true
                index += 1
                continue
            }

            if hasPrefix(bytes, at: index) { index += 2 }
            guard index + digitsPerByte <= bytes.count else { throw error }
            var value: UInt8 = 0
            for byte in bytes[index..<(index + digitsPerByte)] {
                guard let digit = digitValue(byte) else { throw error }
                value = value * radix + digit
            }
            output.append(value)
            index += digitsPerByte
            pendingComma = false
        }

        guard !output.isEmpty, !pendingComma else { throw error }
        return output
    }

    static func isWhitespace(_ byte: UInt8) -> Bool {
        switch byte {
        case 0x09, 0x0A, 0x0D, 0x20: true  // Tab, LF, CR, space
        default: false
        }
    }

    func hasPrefix(_ bytes: [UInt8], at index: Int) -> Bool {
        guard index + 1 < bytes.count else { return false }
        let first = bytes[index]
        let second = bytes[index + 1] | 0x20
        switch self {
        case .hex:
            return (first == 0x30 || first == 0x5C) && second == 0x78 // 0x or \x
        case .binary:
            return first == 0x30 && second == 0x62 // 0b
        }
    }

    func digitValue(_ byte: UInt8) -> UInt8? {
        switch self {
        case .hex:
            switch byte {
            case 0x30...0x39: byte - 0x30
            case 0x41...0x46: byte - 0x41 + 10
            case 0x61...0x66: byte - 0x61 + 10
            default: nil
            }
        case .binary:
            switch byte {
            case 0x30, 0x31: byte - 0x30
            default: nil
            }
        }
    }
}

private extension TextCharset {
    func encode(_ text: String) throws -> [UInt8] {
        guard !text.isEmpty else { return [] }

        switch self {
        case .utf8:
            return Array(text.utf8)
        case .utf16LE, .utf16BE:
            var bytes: [UInt8] = []
            bytes.reserveCapacity(text.utf16.count * 2)
            for unit in text.utf16 {
                let high = UInt8(unit >> 8)
                let low = UInt8(truncatingIfNeeded: unit)
                bytes.append(self == .utf16LE ? low : high)
                bytes.append(self == .utf16LE ? high : low)
            }
            return bytes
        case .latin1, .ascii:
            let maximum: UInt32 = self == .latin1 ? 0xFF : 0x7F
            return try text.unicodeScalars.map {
                guard $0.value <= maximum else { throw TextCodecError.unrepresentableText }
                return UInt8($0.value)
            }
        default:
            guard let bytes = encodeLegacy(text),
                  let decoded = try? decode(bytes),
                  decoded.utf8.elementsEqual(text.utf8) else {
                throw TextCodecError.unrepresentableText
            }
            return bytes
        }
    }

    func decode(_ bytes: [UInt8]) throws -> String {
        guard !bytes.isEmpty else { return "" }

        switch self {
        case .utf8:
            let text = String(decoding: bytes, as: UTF8.self)
            guard text.utf8.elementsEqual(bytes) else { throw TextCodecError.invalidBytes }
            return text
        case .utf16LE, .utf16BE:
            guard bytes.count.isMultiple(of: 2) else { throw TextCodecError.invalidBytes }
            var units: [UInt16] = []
            units.reserveCapacity(bytes.count / 2)
            for index in stride(from: 0, to: bytes.count, by: 2) {
                let first = UInt16(bytes[index])
                let second = UInt16(bytes[index + 1])
                units.append(self == .utf16LE ? second << 8 | first : first << 8 | second)
            }
            let text = String(decoding: units, as: UTF16.self)
            guard text.utf16.elementsEqual(units) else { throw TextCodecError.invalidBytes }
            return text
        case .latin1:
            return String(String.UnicodeScalarView(bytes.map { Unicode.Scalar($0) }))
        case .ascii:
            guard bytes.allSatisfy({ $0 <= 0x7F }) else { throw TextCodecError.invalidBytes }
            return String(decoding: bytes, as: UTF8.self)
        default:
            guard let decoded = decodeLegacy(bytes) else { throw TextCodecError.invalidBytes }
            return decoded
        }
    }

    var legacyName: String {
        switch self {
        case .gbk: "CP936"
        case .gb18030: "GB18030"
        case .big5: "CP950"
        case .shiftJIS: "CP932"
        case .eucKR: "CP949"
        default: preconditionFailure("Expected a legacy charset")
        }
    }

    #if canImport(Darwin)
    // CoreFoundation supports the full GB18030 range including supplementary characters.
    static let gb18030Encoding = String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(
        CFStringEncoding(CFStringEncodings.GB_18030_2000.rawValue)
    ))
    static let gbkEncoding = String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(
        CFStringEncoding(CFStringEncodings.dosChineseSimplif.rawValue)
    ))
    #endif

    func encodeLegacy(_ text: String) -> [UInt8]? {
        #if canImport(Darwin)
        if self == .gb18030 {
            // CoreFoundation interprets these leading scalars as byte order marks.
            // An ASCII prefix allows encoding them as ordinary text.
            if let first = text.unicodeScalars.first, first.value == 0xFEFF || first.value == 0xFFFE {
                return ("\u{0}" + text).data(using: Self.gb18030Encoding).map { Array($0.dropFirst()) }
            }
            return text.data(using: Self.gb18030Encoding).map { Array($0) }
        }
        if self == .gbk {
            guard let data = text.data(using: Self.gbkEncoding) else { return nil }
            return Self.mapGBKEuros(Array(data), toWindows: true)
        }
        #endif

        return Self.transcode(Array(text.utf8), from: "UTF-8", to: legacyName)
    }

    func decodeLegacy(_ bytes: [UInt8]) -> String? {
        #if canImport(Darwin)
        if self == .gb18030 {
            // CoreFoundation also accepts a standalone Windows GBK euro byte.
            // GB18030 uses A2 E3. A trail byte can still be 80.
            if bytes.contains(0x80) {
                var index = 0
                while index < bytes.count {
                    let lead = bytes[index]
                    guard lead != 0x80 else { return nil }
                    if lead < 0x80 {
                        index += 1
                    } else if index + 1 < bytes.count, (0x30...0x39).contains(bytes[index + 1]) {
                        index += 4
                    } else {
                        index += 2
                    }
                }
            }
            return String(data: Data(bytes), encoding: Self.gb18030Encoding)
        }
        if self == .gbk {
            let input = bytes.contains(0x80) ? Self.mapGBKEuros(bytes, toWindows: false) : bytes
            return String(data: Data(input), encoding: Self.gbkEncoding)
        }
        #endif

        guard let utf8 = Self.transcode(bytes, from: legacyName, to: "UTF-8") else { return nil }
        return try? TextCharset.utf8.decode(utf8)
    }

    #if canImport(Darwin)
    // CoreFoundation CP936 uses A2 E3 for the euro sign. Remap complete characters,
    // since 80 and A2 can also be trail bytes of other characters.
    static func mapGBKEuros(_ bytes: [UInt8], toWindows: Bool) -> [UInt8] {
        var result: [UInt8] = []
        result.reserveCapacity(bytes.count)
        var index = 0
        while index < bytes.count {
            let byte = bytes[index]
            let width = byte > 0x80 && index + 1 < bytes.count ? 2 : 1
            let character = bytes[index..<(index + width)]
            if toWindows, character.elementsEqual([0xA2, 0xE3]) {
                result.append(0x80)
            } else if !toWindows, byte == 0x80 {
                result.append(contentsOf: [0xA2, 0xE3])
            } else {
                result.append(contentsOf: character)
            }
            index += width
        }
        return result
    }
    #endif

    static func transcode(_ bytes: [UInt8], from source: String, to target: String) -> [UInt8]? {
        guard !bytes.isEmpty else { return [] }
        guard let descriptor = iconv_open(target, source), descriptor != OpaquePointer(bitPattern: -1) else {
            return nil
        }
        defer { iconv_close(descriptor) }

        var input = bytes
        var output = [UInt8](repeating: 0, count: bytes.count * 4)
        var inputRemaining = input.count
        var outputRemaining = output.count
        let conversions = input.withUnsafeMutableBytes { inputBuffer in
            output.withUnsafeMutableBytes { outputBuffer in
                var sourcePointer = inputBuffer.baseAddress?.assumingMemoryBound(to: CChar.self)
                var targetPointer = outputBuffer.baseAddress?.assumingMemoryBound(to: CChar.self)
                return iconv(descriptor, &sourcePointer, &inputRemaining, &targetPointer, &outputRemaining)
            }
        }
        // These stateless charsets require no final shift sequence. Reject incomplete or lossy conversion.
        guard conversions == 0, inputRemaining == 0 else { return nil }
        return Array(output.dropLast(outputRemaining))
    }
}
