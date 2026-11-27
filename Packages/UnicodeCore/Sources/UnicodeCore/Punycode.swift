import Foundation

/// RFC 3492 Punycode for one Unicode label, without IDN mapping or validation.
internal enum Punycode {
    private static let base = 36
    private static let minimumThreshold = 1
    private static let maximumThreshold = 26
    private static let skew = 38
    private static let damp = 700
    private static let initialBias = 72
    private static let initialCodePoint = 128
    private static let delimiter: Unicode.Scalar = "-"

    static func encode(_ input: String) throws -> String {
        let codePoints = input.unicodeScalars.map { Int($0.value) }
        var output = ""

        for scalar in input.unicodeScalars where scalar.value < 0x80 {
            output.unicodeScalars.append(scalar)
        }

        let basicCount = output.unicodeScalars.count
        var handledCount = basicCount
        if basicCount > 0 {
            output.unicodeScalars.append(delimiter)
        }

        var codePoint = initialCodePoint
        var delta = 0
        var bias = initialBias

        while handledCount < codePoints.count {
            guard let nextCodePoint = codePoints.lazy.filter({ $0 >= codePoint }).min() else {
                throw invalid("Punycode input cannot be encoded.")
            }

            let distance = nextCodePoint - codePoint
            let (increment, multiplicationOverflow) = distance.multipliedReportingOverflow(
                by: handledCount + 1
            )
            let (nextDelta, additionOverflow) = delta.addingReportingOverflow(increment)
            guard !multiplicationOverflow, !additionOverflow else {
                throw invalid("Punycode arithmetic overflow.")
            }
            delta = nextDelta
            codePoint = nextCodePoint

            for value in codePoints {
                if value < codePoint {
                    let (nextDelta, overflow) = delta.addingReportingOverflow(1)
                    guard !overflow else {
                        throw invalid("Punycode arithmetic overflow.")
                    }
                    delta = nextDelta
                }

                if value == codePoint {
                    var quotient = delta
                    var weight = base

                    while true {
                        let threshold = threshold(for: weight, bias: bias)
                        if quotient < threshold {
                            break
                        }

                        let digit = threshold + (quotient - threshold) % (base - threshold)
                        output.unicodeScalars.append(try encodedDigit(digit))
                        quotient = (quotient - threshold) / (base - threshold)
                        weight += base
                    }

                    output.unicodeScalars.append(try encodedDigit(quotient))
                    bias = adapt(
                        delta: delta,
                        pointCount: handledCount + 1,
                        isFirstTime: handledCount == basicCount
                    )
                    delta = 0
                    handledCount += 1
                }
            }

            let (incrementedDelta, deltaOverflow) = delta.addingReportingOverflow(1)
            let (incrementedCodePoint, codePointOverflow) = codePoint.addingReportingOverflow(1)
            guard !deltaOverflow, !codePointOverflow else {
                throw invalid("Punycode arithmetic overflow.")
            }
            delta = incrementedDelta
            codePoint = incrementedCodePoint
        }

        return output
    }

    static func decode(_ input: String) throws -> String {
        let encodedScalars = Array(input.unicodeScalars)
        var output: [Int] = []
        var inputIndex = 0

        if let delimiterIndex = encodedScalars.lastIndex(of: delimiter) {
            for scalar in encodedScalars[..<delimiterIndex] {
                guard scalar.value < 0x80 else {
                    throw invalid("Punycode basic segment contains non-ASCII text.")
                }
                output.append(Int(scalar.value))
            }
            inputIndex = delimiterIndex + 1
        }

        var codePoint = initialCodePoint
        var insertionIndex = 0
        var bias = initialBias

        while inputIndex < encodedScalars.count {
            let previousInsertionIndex = insertionIndex
            var weight = 1
            var digitPosition = base

            while true {
                guard inputIndex < encodedScalars.count else {
                    throw invalid("Punycode input ends in an incomplete sequence.")
                }

                let digit = try decodedDigit(encodedScalars[inputIndex])
                inputIndex += 1

                let (increment, multiplicationOverflow) = digit.multipliedReportingOverflow(by: weight)
                let (nextIndex, additionOverflow) = insertionIndex.addingReportingOverflow(increment)
                guard !multiplicationOverflow, !additionOverflow else {
                    throw invalid("Punycode arithmetic overflow.")
                }
                insertionIndex = nextIndex

                let threshold = threshold(for: digitPosition, bias: bias)
                if digit < threshold {
                    break
                }

                let (nextWeight, overflow) = weight.multipliedReportingOverflow(
                    by: base - threshold
                )
                guard !overflow else {
                    throw invalid("Punycode arithmetic overflow.")
                }
                weight = nextWeight
                digitPosition += base
            }

            let pointCount = output.count + 1
            bias = adapt(
                delta: insertionIndex - previousInsertionIndex,
                pointCount: pointCount,
                isFirstTime: previousInsertionIndex == 0
            )

            let codePointIncrement = insertionIndex / pointCount
            let (nextCodePoint, overflow) = codePoint.addingReportingOverflow(codePointIncrement)
            guard !overflow,
                  let scalar = Unicode.Scalar(nextCodePoint),
                  !(0xD800...0xDFFF).contains(nextCodePoint) else {
                throw invalid("Punycode decodes to an invalid Unicode scalar.")
            }
            codePoint = nextCodePoint
            insertionIndex %= pointCount
            output.insert(Int(scalar.value), at: insertionIndex)
            insertionIndex += 1
        }

        var decoded = ""
        decoded.unicodeScalars.reserveCapacity(output.count)
        for value in output {
            guard let scalar = Unicode.Scalar(value) else {
                throw invalid("Punycode decodes to an invalid Unicode scalar.")
            }
            decoded.unicodeScalars.append(scalar)
        }
        return decoded
    }

    private static func threshold(for position: Int, bias: Int) -> Int {
        if position <= bias {
            return minimumThreshold
        }
        if position >= bias + maximumThreshold {
            return maximumThreshold
        }
        return position - bias
    }

    private static func adapt(delta: Int, pointCount: Int, isFirstTime: Bool) -> Int {
        var adjustedDelta = isFirstTime ? delta / damp : delta / 2
        adjustedDelta += adjustedDelta / pointCount

        var position = 0
        let adaptationLimit = ((base - minimumThreshold) * maximumThreshold) / 2
        while adjustedDelta > adaptationLimit {
            adjustedDelta /= base - minimumThreshold
            position += base
        }

        return position
            + ((base - minimumThreshold + 1) * adjustedDelta) / (adjustedDelta + skew)
    }

    private static func encodedDigit(_ digit: Int) throws -> Unicode.Scalar {
        let value: Int
        switch digit {
        case 0..<26:
            value = 0x61 + digit
        case 26..<36:
            value = 0x30 + digit - 26
        default:
            throw invalid("Punycode contains an invalid digit.")
        }

        guard let scalar = Unicode.Scalar(value) else {
            throw invalid("Punycode contains an invalid digit.")
        }
        return scalar
    }

    private static func decodedDigit(_ scalar: Unicode.Scalar) throws -> Int {
        switch scalar.value {
        case 0x30...0x39:
            return Int(scalar.value - 0x30) + 26
        case 0x41...0x5A:
            return Int(scalar.value - 0x41)
        case 0x61...0x7A:
            return Int(scalar.value - 0x61)
        default:
            throw invalid("Punycode contains an invalid digit.")
        }
    }

    private static func invalid(_ reason: String) -> UnicodeConversionError {
        .invalidIDN(reason)
    }
}
