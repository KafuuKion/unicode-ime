import Testing
@testable import UnicodeCore

struct ByteCodecsTests {
    @Test(arguments: [
        (TextCharset.utf8, "A中😀", "41 E4 B8 AD F0 9F 98 80"),
        (.utf16LE, "A中😀", "41 00 2D 4E 3D D8 00 DE"),
        (.utf16BE, "A中😀", "00 41 4E 2D D8 3D DE 00"),
        (.gbk, "中文", "D6 D0 CE C4"),
        (.gbk, "亐€亐", "81 80 80 81 80"),
        (.gb18030, "中€😀", "D6 D0 A2 E3 94 39 FC 36"),
        (.gb18030, "\u{FEFF}😀", "84 31 95 33 94 39 FC 36"),
        (.big5, "繁體十", "C1 63 C5 E9 A4 51"),
        (.shiftJIS, "日本語～", "93 FA 96 7B 8C EA 81 60"),
        (.eucKR, "한글똠", "C7 D1 B1 DB 8C 63"),
        (.latin1, "\u{80}éÿ", "80 E9 FF"),
        (.ascii, "A\u{0}~", "41 00 7E"),
    ])
    func encodesAndDecodesKnownBytes(charset: TextCharset, text: String, hex: String) throws {
        #expect(try UnicodeTransformer.encodeBytes(text, charset: charset, format: .hex) == hex)
        #expect(try UnicodeTransformer.decodeBytes(hex, charset: charset, format: .hex) == text)
    }

    @Test func acceptsSeparatedPrefixedAndContinuousBytes() throws {
        #expect(try UnicodeTransformer.convertBytes(#"00,0xfF\X41 0x420X43"#, from: .hex, to: .binary)
                == "00000000 11111111 01000001 01000010 01000011")
        #expect(try UnicodeTransformer.convertBytes("0000000011111111,\n0B010000010b01000010\t01000011",
                                                   from: .binary, to: .hex) == "00 FF 41 42 43")
        #expect(try UnicodeTransformer.convertBytes("fe012f", from: .hex, to: .hex) == "FE 01 2F")
        #expect(try UnicodeTransformer.convertBytes(#"\x41\x42"#, from: .hex, to: .hex) == "41 42")
        #expect(try UnicodeTransformer.convertBytes("0xABCD", from: .hex, to: .hex) == "AB CD")
    }

    @Test func transcodesSourceBytesAndSelectsTargetFormat() throws {
        #expect(try UnicodeTransformer.decodeBytes("D6D0", charset: .gbk, format: .hex, target: .utf8)
                == "E4 B8 AD")
        #expect(try UnicodeTransformer.decodeBytes("11010110 11010000", charset: .gbk, format: .binary,
                                                   target: .utf16BE, targetFormat: .binary)
                == "01001110 00101101")
        #expect(try UnicodeTransformer.encodeBytes("A", charset: .utf16LE, format: .binary)
                == "01000001 00000000")
        #expect(try UnicodeTransformer.decodeBytes("01000001 00000000", charset: .utf16LE, format: .binary) == "A")
        #expect(throws: TextCodecError.unrepresentableText) {
            try UnicodeTransformer.decodeBytes("D6D0", charset: .gbk, format: .hex, target: .ascii)
        }
    }

    @Test func preservesBOMAndUnnormalizedText() throws {
        let text = "\u{FEFF}\u{FEFF}e\u{0301}\u{FFFD}"
        let samples: [(TextCharset, String)] = [
            (.utf8, "EF BB BF EF BB BF 65 CC 81 EF BF BD"),
            (.utf16LE, "FF FE FF FE 65 00 01 03 FD FF"),
            (.utf16BE, "FE FF FE FF 00 65 03 01 FF FD"),
        ]
        for (charset, hex) in samples {
            #expect(try UnicodeTransformer.encodeBytes(text, charset: charset, format: .hex) == hex)
            let decoded = try UnicodeTransformer.decodeBytes(hex, charset: charset, format: .hex)
            #expect(decoded.utf8.elementsEqual(text.utf8))
        }
    }

    @Test(arguments: [" ", ",", ",41", "41,", "41, ,42", "A", "0x", "0x0x41", "4 1", "A0x42", "41\\x4", "G0", "４１"])
    func rejectsMalformedHex(_ input: String) {
        #expect(throws: TextCodecError.invalidHex) {
            try UnicodeTransformer.convertBytes(input, from: .hex, to: .binary)
        }
    }

    @Test(arguments: [" \t", "0b", "0b0b01000001", "0100000", "0100 0001", "01000002", "0b010000010b01"])
    func rejectsMalformedBinary(_ input: String) {
        #expect(throws: TextCodecError.invalidBinary) {
            try UnicodeTransformer.decodeBytes(input, charset: .ascii, format: .binary)
        }
    }

    @Test(arguments: [
        (TextCharset.utf8, "FF"), (.utf8, "C0 80"), (.utf8, "ED A0 80"),
        (.utf16LE, "41"), (.utf16LE, "00 D8"), (.utf16LE, "00 D8 41 00"),
        (.utf16BE, "DC 00"), (.utf16BE, "DC 00 D8 00"),
        (.gbk, "81"), (.gbk, "81 7F"), (.gbk, "81 30 81 30"),
        (.gb18030, "94 39 FC"), (.gb18030, "FE 39 FE 39"), (.gb18030, "80"),
        (.big5, "A4"), (.shiftJIS, "82"), (.eucKR, "81"), (.ascii, "80"),
    ])
    func rejectsInvalidCharsetBytes(charset: TextCharset, hex: String) {
        #expect(throws: TextCodecError.invalidBytes) {
            try UnicodeTransformer.decodeBytes(hex, charset: charset, format: .hex)
        }
    }

    @Test(arguments: [
        (TextCharset.ascii, "é"), (.latin1, "€"), (.latin1, "e\u{0301}"),
        (.gbk, "中😀"), (.big5, "😀"), (.shiftJIS, "〜"), (.eucKR, "😀"),
    ])
    func rejectsLossyCharsetConversions(charset: TextCharset, text: String) {
        #expect(throws: TextCodecError.unrepresentableText) {
            try UnicodeTransformer.encodeBytes(text, charset: charset, format: .hex)
        }
    }

    @Test func handlesEmptyInput() throws {
        for charset in TextCharset.allCases {
            for format in ByteFormat.allCases {
                #expect(try UnicodeTransformer.encodeBytes("", charset: charset, format: format) == "")
                #expect(try UnicodeTransformer.decodeBytes("", charset: charset, format: format) == "")
                #expect(try UnicodeTransformer.decodeBytes("", charset: charset, format: format, target: .gb18030) == "")
            }
        }
        #expect(try UnicodeTransformer.convertBytes("", from: .hex, to: .binary) == "")
    }
}
