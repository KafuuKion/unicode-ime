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
