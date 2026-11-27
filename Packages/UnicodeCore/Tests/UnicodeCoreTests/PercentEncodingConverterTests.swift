import Testing
@testable import UnicodeCore

struct PercentEncodingConverterTests {
    @Test("Encoding preserves every ASCII byte exactly")
    func preservesEveryASCIIByte() {
        let ascii = String(decoding: Array(UInt8(0)...UInt8(127)), as: UTF8.self)

        #expect(PercentEncodingConverter.encode(ascii) == ascii)
    }

    @Test("Encoding emits uppercase percent escapes for every non-ASCII UTF-8 byte")
    func encodesNonASCIIUTF8() {
        #expect(
            PercentEncodingConverter.encode("ASCII % + é你😀")
                == "ASCII % + %C3%A9%E4%BD%A0%F0%9F%98%80"
        )
    }

    @Test("Decoding converts embedded byte runs and preserves surrounding text")
    func decodesEmbeddedRuns() throws {
        #expect(
            try PercentEncodingConverter.decode("left=%41, word=%c3%a9, han=%E4%BD%A0; raw text")
                == "left=A, word=é, han=你; raw text"
        )
        #expect(try PercentEncodingConverter.decode("plain ASCII and 文字") == "plain ASCII and 文字")
        #expect(try PercentEncodingConverter.decode("").isEmpty)
        #expect(try PercentEncodingConverter.decode("%EF%BB%BF%41/%EF%BB%BF") == "\u{FEFF}A/\u{FEFF}")
        let withBOM = "\u{FEFF} A\u{FEFF} B"
        #expect(try PercentEncodingConverter.decode(PercentEncodingConverter.encode(withBOM)) == withBOM)
    }

    @Test("Incomplete and nonhex percent escapes throw their visible fragment")
    func rejectsMalformedEscapes() {
        #expect(throws: UnicodeConversionError.invalidPercentEncoding("%")) {
            try PercentEncodingConverter.decode("trailing%")
        }
        #expect(throws: UnicodeConversionError.invalidPercentEncoding("%A")) {
            try PercentEncodingConverter.decode("trailing%A")
        }
        #expect(throws: UnicodeConversionError.invalidPercentEncoding("%G0")) {
            try PercentEncodingConverter.decode("bad=%G0")
        }
        #expect(throws: UnicodeConversionError.invalidPercentEncoding("%2Z")) {
            try PercentEncodingConverter.decode("%41%2Z")
        }
        #expect(throws: UnicodeConversionError.invalidPercentEncoding("%A😀")) {
            try PercentEncodingConverter.decode("%A😀")
        }
    }

    @Test("Decoded percent runs must form valid UTF-8")
    func rejectsInvalidUTF8() {
        #expect(throws: UnicodeConversionError.invalidUTF8) {
            try PercentEncodingConverter.decode("bad=%C3%28")
        }
        #expect(throws: UnicodeConversionError.invalidUTF8) {
            try PercentEncodingConverter.decode("bad=%FF")
        }
    }
}
