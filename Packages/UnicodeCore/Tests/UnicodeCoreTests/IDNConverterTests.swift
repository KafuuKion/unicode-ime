import Testing
@testable import UnicodeCore

struct IDNConverterTests {
    @Test("IDN encoding uses nontransitional UTS 46 and RFC 3492")
    func encodeUnicodeDomains() throws {
        #expect(try IDNConverter.encode("bücher.example") == "xn--bcher-kva.example")
        #expect(try IDNConverter.encode("faß.de") == "xn--fa-hia.de")
        #expect(try IDNConverter.encode("例え.テスト") == "xn--r8jz45g.xn--zckzah")
    }

    @Test("IDN decoding uses the first-party Punycode codec")
    func decodeUnicodeDomains() throws {
        #expect(try IDNConverter.decode("xn--bcher-kva.example") == "bücher.example")
        #expect(try IDNConverter.decode("xn--fa-hia.de") == "faß.de")
        #expect(try IDNConverter.decode("xn--r8jz45g.xn--zckzah") == "例え.テスト")
    }

    @Test("IDN conversion maps equivalent dots and preserves one root dot")
    func dotsAndRoot() throws {
        #expect(try IDNConverter.encode("bücher。example．") == "xn--bcher-kva.example.")
        #expect(try IDNConverter.decode("xn--bcher-kva｡example.") == "bücher.example.")
        #expect(try IDNConverter.encode("EXAMPLE.COM") == "example.com")
    }

    @Test("Numeric labels retain domain spelling instead of URL IPv4 normalization")
    func preservesNumericDomainLabels() throws {
        // Keep these vectors identical to Web/tests/conversions.test.ts.
        let cases: [(input: String, ascii: String, unicode: String)] = [
            ("1234", "1234", "1234"),
            ("example.123", "example.123", "example.123"),
            ("1.2.3", "1.2.3", "1.2.3"),
            ("001.002.003.004", "001.002.003.004", "001.002.003.004"),
            ("1.2.3.0x4", "1.2.3.0x4", "1.2.3.0x4"),
            ("EXAMPLE.0X4.", "example.0x4.", "example.0x4."),
            ("bücher.123", "xn--bcher-kva.123", "bücher.123"),
            ("１２３。ＥＸＡＭＰＬＥ．", "123.example.", "123.example."),
        ]

        for entry in cases {
            #expect(try IDNConverter.encode(entry.input) == entry.ascii)
            #expect(try IDNConverter.decode(entry.ascii) == entry.unicode)
        }
    }

    @Test("UTS 46 validation includes empty mapped labels and cross-label Bidi rules", arguments: [
        "a.\u{00AD}.com",
        "\u{00AD}",
        "1.مثال",
        "a\u{200D}b.com",
        "aא.com",
    ])
    func preservesWholeDomainValidation(input: String) {
        #expect(isInvalidIDN { try IDNConverter.encode(input) })
        #expect(isInvalidIDN { try IDNConverter.decode(input) })
    }

    @Test("Bidi rules accept RTL digits and NSM tails and reject mixed directions")
    func validatesBidiRuleVectors() throws {
        // Keep these vectors identical to Web/tests/conversions.test.ts.
        let accepted = ["مثال.example", "مثال1.example", "مثال١.example", "אב\u{05B0}.example", "abc123.مثال", "123.example"]
        for input in accepted {
            let ascii = try IDNConverter.encode(input)
            #expect(try IDNConverter.encode(ascii) == ascii)
            #expect(try IDNConverter.decode(ascii) == input)
        }

        let rejected = ["abcא.example", "אa.example", "1א.example", "123.مثال", "مثال1١.example"]
        for input in rejected {
            #expect(isInvalidIDN { try IDNConverter.encode(input) })
            #expect(isInvalidIDN { try IDNConverter.decode(input) })
            let ascii = try input.split(separator: ".").map { label in
                label.unicodeScalars.contains(where: { !$0.isASCII })
                    ? "xn--" + (try Punycode.encode(String(label))) : String(label)
            }.joined(separator: ".")
            #expect(isInvalidIDN { try IDNConverter.encode(ascii) })
            #expect(isInvalidIDN { try IDNConverter.decode(ascii) })
        }
    }

    @Test("IDN conversion rejects non-domain URL components", arguments: [
        "https://example.com",
        "example.com/path",
        "example.com?query",
        "example.com#fragment",
        "user@example.com",
        "example.com:443"
    ])
    func rejectsURLSyntax(input: String) {
        #expect(isInvalidIDN { try IDNConverter.encode(input) })
        #expect(isInvalidIDN { try IDNConverter.decode(input) })
    }

    @Test("IDN conversion rejects empty labels", arguments: [
        "",
        ".",
        ".example",
        "example..com",
        "example.com.."
    ])
    func rejectsEmptyLabels(input: String) {
        #expect(isInvalidIDN { try IDNConverter.encode(input) })
        #expect(isInvalidIDN { try IDNConverter.decode(input) })
    }

    @Test("IDN conversion rejects malformed A-labels", arguments: [
        "xn--.com",
        "xn--abc-.com",
        "xn--a.com",
        "xn--bcher-kva-.com",
        "ab--cd.com",
        "-example.com",
        "example-.com",
        "under_score.com"
    ])
    func rejectsMalformedALabels(input: String) {
        #expect(isInvalidIDN { try IDNConverter.encode(input) })
        #expect(isInvalidIDN { try IDNConverter.decode(input) })
    }

    @Test("IDN conversion rejects labels and domains beyond DNS ASCII limits")
    func rejectsOverlongNames() {
        let overlongLabel = String(repeating: "a", count: 64) + ".com"
        let overlongDomain = [
            String(repeating: "a", count: 63),
            String(repeating: "b", count: 63),
            String(repeating: "c", count: 63),
            String(repeating: "d", count: 62)
        ].joined(separator: ".")

        #expect(isInvalidIDN { try IDNConverter.encode(overlongLabel) })
        #expect(isInvalidIDN { try IDNConverter.decode(overlongLabel) })
        #expect(isInvalidIDN { try IDNConverter.encode(overlongDomain) })
        #expect(isInvalidIDN { try IDNConverter.decode(overlongDomain) })
    }

    @Test("IDN conversion accepts the maximum ASCII domain length")
    func acceptsMaximumDomainLength() throws {
        let domain = [
            String(repeating: "a", count: 63),
            String(repeating: "b", count: 63),
            String(repeating: "c", count: 63),
            String(repeating: "d", count: 61)
        ].joined(separator: ".")

        #expect(domain.utf8.count == 253)
        #expect(try IDNConverter.encode(domain) == domain)
        #expect(try IDNConverter.decode(domain + ".") == domain + ".")
    }

    private func isInvalidIDN(_ operation: () throws -> String) -> Bool {
        do {
            _ = try operation()
            return false
        } catch UnicodeConversionError.invalidIDN {
            return true
        } catch {
            return false
        }
    }
}
