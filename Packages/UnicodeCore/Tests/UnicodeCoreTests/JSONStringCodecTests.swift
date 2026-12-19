import Testing
@testable import UnicodeCore

struct JSONStringCodecTests {
    @Test func usesJSONStringifyEscapesAndPreservesScalars() throws {
        let text = "  中😀 /\"\\\u{08}\u{0C}\n\r\t\u{00}\u{0B}\u{1F}\u{2028}\u{2029} "
        let unquoted = #"  中😀 /\"\\\b\f\n\r\t\u0000\u000b\u001f"# + "\u{2028}\u{2029} "
        let quoted = "\"" + unquoted + "\""
        #expect(UnicodeTransformer.encodeJSONString(text) == quoted)
        #expect(UnicodeTransformer.encodeJSONString(text, quoted: false) == unquoted)
        #expect(try UnicodeTransformer.decodeJSONString(quoted) == text)
        #expect(try UnicodeTransformer.decodeJSONString(unquoted) == text)
        #expect(try UnicodeTransformer.decodeJSONString(#"\uFEFF\u0065\u0301\uD83D\uDE00\/"#)
                .utf8.elementsEqual("\u{FEFF}e\u{0301}😀/".utf8))
    }

    @Test func decodesContentWithoutTrimmingSpaces() throws {
        #expect(try UnicodeTransformer.decodeJSONString("  ") == "  ")
        #expect(try UnicodeTransformer.decodeJSONString("  false  ") == "  false  ")
        #expect(try UnicodeTransformer.decodeJSONString(#""  a  ""#) == "  a  ")
        #expect(try UnicodeTransformer.decodeJSONString("\t \"  a  \"\r\n") == "  a  ")
        #expect(try UnicodeTransformer.decodeJSONString(#"\"a\""#) == "\"a\"")
        #expect(try UnicodeTransformer.decodeJSONString("") == "")
        #expect(try UnicodeTransformer.decodeJSONString(#""""#) == "")
        #expect(UnicodeTransformer.encodeJSONString("") == #""""#)
        #expect(UnicodeTransformer.encodeJSONString("", quoted: false) == "")
    }

    @Test(arguments: [
        #"\x41"#, #"\q"#, #"\u00"#, #"\uG001"#, #"\uD800"#, #"\uDC00"#, #"\uD800\u0061"#,
        #""a"#, #"a"b"#, #""a" "b""#, "\u{A0}\"a\"", "a\tb", "\"a\nb\"", "a\\",
    ])
    func rejectsInvalidJSONStringContent(_ input: String) {
        #expect(throws: TextCodecError.invalidJSON) {
            try UnicodeTransformer.decodeJSONString(input)
        }
    }
}
