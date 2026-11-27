import Foundation

/// UTF-8 percent encoding that leaves ASCII bytes unchanged.
public enum PercentEncodingConverter {
    /// Preserves every ASCII scalar and percent-encodes every byte of non-ASCII scalars.
    public static func encode(_ input: String) -> String {
        var output = ""
        output.reserveCapacity(input.utf8.count)

        for scalar in input.unicodeScalars {
            if scalar.isASCII {
                output.unicodeScalars.append(scalar)
            } else {
                for byte in String(scalar).utf8 {
                    output.append("%")
                    output.append(hexDigit(for: byte >> 4))
                    output.append(hexDigit(for: byte & 0x0F))
                }
            }
        }

        return output
    }

    /// Decodes embedded runs of `%HH` bytes while preserving surrounding raw text.
    public static func decode(_ input: String) throws -> String {
        let scalars = Array(input.unicodeScalars)
        var output = ""
        output.reserveCapacity(input.utf8.count)
        var index = 0

        while index < scalars.count {
            guard scalars[index].value == 0x25 else {
                output.unicodeScalars.append(scalars[index])
                index += 1
                continue
            }

            var bytes: [UInt8] = []
            while index < scalars.count, scalars[index].value == 0x25 {
                let fragmentEnd = min(index + 3, scalars.count)
                guard index + 2 < scalars.count,
                      let high = hexValue(of: scalars[index + 1]),
                      let low = hexValue(of: scalars[index + 2]) else {
                    throw UnicodeConversionError.invalidPercentEncoding(
                        string(from: scalars[index..<fragmentEnd])
                    )
                }

                bytes.append((high << 4) | low)
                index += 3
            }

            guard let decoded = String(bytes: bytes, encoding: .utf8) else {
                throw UnicodeConversionError.invalidUTF8
            }
            // Some Foundation decoders strip a leading BOM. A percent run represents literal bytes.
            if bytes.starts(with: [0xEF, 0xBB, 0xBF]), decoded.utf8.count < bytes.count {
                output.unicodeScalars.append("\u{FEFF}")
            }
            output.append(decoded)
        }

        return output
    }

    private static func hexDigit(for value: UInt8) -> Character {
        let ascii = value < 10 ? 0x30 + value : 0x41 + value - 10
        return Character(Unicode.Scalar(ascii))
    }

    private static func hexValue(of scalar: Unicode.Scalar) -> UInt8? {
        switch scalar.value {
        case 0x30...0x39:
            UInt8(scalar.value - 0x30)
        case 0x41...0x46:
            UInt8(scalar.value - 0x41 + 10)
        case 0x61...0x66:
            UInt8(scalar.value - 0x61 + 10)
        default:
            nil
        }
    }

    private static func string(from scalars: ArraySlice<Unicode.Scalar>) -> String {
        var result = ""
        for scalar in scalars {
            result.unicodeScalars.append(scalar)
        }
        return result
    }
}
