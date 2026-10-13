import Testing
@testable import UnicodeCore

struct UnicodeEscapeConverterTests {
    @Test("Escape mode and format catalogs are complete")
    func completeCatalogs() {
        #expect(UnicodeEscapeMode.allCases == [.common, .broad])
        #expect(UnicodeEscapeFormat.allCases == [
            .utf16,
            .swift,
            .uPlus,
            .htmlHex,
            .htmlDecimal
        ])
    }

    @Test("Encoding escapes every scalar with uppercase hexadecimal digits")
    func encodesEveryScalar() {
        let input = "A你😀"

        #expect(
            UnicodeEscapeConverter.encode(input, format: .utf16)
                == "\\u0041\\u4F60\\uD83D\\uDE00"
        )
        #expect(
            UnicodeEscapeConverter.encode(input, format: .swift)
                == "\\u{41}\\u{4F60}\\u{1F600}"
        )
        #expect(
            UnicodeEscapeConverter.encode(input, format: .uPlus)
                == "U+0041U+4F60U+1F600"
        )
        #expect(
            UnicodeEscapeConverter.encode(input, format: .htmlHex)
                == "&#x41;&#x4F60;&#x1F600;"
        )
        #expect(
            UnicodeEscapeConverter.encode(input, format: .htmlDecimal)
                == "&#65;&#20320;&#128512;"
        )
        #expect(
            UnicodeEscapeConverter.encode("e\u{0301}", format: .swift)
                == "\\u{65}\\u{301}"
        )
    }

    @Test("Common mode decodes embedded UTF-16 and Swift forms")
    func decodesCommonForms() {
        let result = UnicodeEscapeConverter.decode(
            "han=\\u4F60; smile=\\uD83D\\uDE00; swift=\\u{1F642}; raw=文字"
        )

        #expect(result.output == "han=你; smile=😀; swift=🙂; raw=文字")
        #expect(result.issues.isEmpty)
    }

    @Test("Broad mode adds U+ and HTML numeric forms")
    func decodesBroadForms() {
        let result = UnicodeEscapeConverter.decode(
            "U+4F60 &#x1f600; &#20320;",
            mode: .broad
        )

        #expect(result.output == "你 😀 你")
        #expect(result.issues.isEmpty)
    }

    @Test("Common mode leaves broad-only forms untouched without issues")
    func commonModePreservesBroadForms() {
        let input = "U+4F60 &#x1F600; &#20320;"
        let result = UnicodeEscapeConverter.decode(input, mode: .common)

        #expect(result.output == input)
        #expect(result.issues.isEmpty)
    }

    @Test("Every encoded format decodes back to the original scalar sequence")
    func roundTripsAllFormats() {
        let input = "A你😀e\u{0301}"

        for format in UnicodeEscapeFormat.allCases {
            let encoded = UnicodeEscapeConverter.encode(input, format: format)
            let mode: UnicodeEscapeMode = switch format {
            case .utf16, .swift: .common
            case .uPlus, .htmlHex, .htmlDecimal: .broad
            }
            let decoded = UnicodeEscapeConverter.decode(encoded, mode: mode)

            #expect(decoded.output.unicodeScalars.elementsEqual(input.unicodeScalars))
            #expect(decoded.issues.isEmpty)
        }
    }

    @Test("Invalid common candidates remain verbatim and report concise issues")
    func preservesInvalidCommonCandidates() {
        let input = "bad=\\u12G4 high=\\uD83D scalar=\\u{110000} short=\\u12"
        let result = UnicodeEscapeConverter.decode(input)

        #expect(result.output == input)
        #expect(result.issues == [
            .invalidUnicodeEscape("\\u12G4"),
            .invalidUnicodeEscape("\\uD83D"),
            .invalidUnicodeEscape("\\u{110000}"),
            .invalidUnicodeEscape("\\u12")
        ])
    }

    @Test("Invalid broad candidates remain verbatim and report concise issues")
    func preservesInvalidBroadCandidates() {
        let input = "short=U+12 hex=&#xZZ; decimal=&#12"
        let result = UnicodeEscapeConverter.decode(input, mode: .broad)

        #expect(result.output == input)
        #expect(result.issues == [
            .invalidUnicodeEscape("U+12"),
            .invalidUnicodeEscape("&#xZZ;"),
            .invalidUnicodeEscape("&#12")
        ])
    }

    @Test("Unpaired UTF-16 surrogates remain visible")
    func preservesUnpairedSurrogates() {
        let input = "\\uD83D / \\uDE00"
        let result = UnicodeEscapeConverter.decode(input)

        #expect(result.output == input)
        #expect(result.issues == [
            .invalidUnicodeEscape("\\uD83D"),
            .invalidUnicodeEscape("\\uDE00")
        ])
    }

    @Test("Invalid candidates do not consume later supported escape candidates")
    func recoversAtNextCandidate() {
        // Keep these vectors identical to Web/tests/conversions.test.ts.
        let cases: [(input: String, output: String, issue: String)] = [
            ("\\u{Z \\u{41}", "\\u{Z A", "\\u{"),
            ("&#Z &#65;", "&#Z A", "&#"),
            ("\\uZZ\\u0041", "\\uZZA", "\\uZZ"),
            ("\\u12\\u0041", "\\u12A", "\\u12"),
            ("\\u{41 U+0042", "\\u{41 B", "\\u{41"),
            ("&#12\\u0041", "&#12A", "&#12"),
            ("\\u{ZZ}", "\\u{ZZ}", "\\u{ZZ}"),
            ("&#xZZ;", "&#xZZ;", "&#xZZ;"),
        ]

        for entry in cases {
            let result = UnicodeEscapeConverter.decode(entry.input, mode: .broad)
            #expect(result.output == entry.output)
            #expect(result.issues == [.invalidUnicodeEscape(entry.issue)])
        }
    }

    @Test("Common-mode recovery only recognizes common-mode escape candidates")
    func recoveryRespectsMode() {
        let result = UnicodeEscapeConverter.decode("\\u{ZZ U+0041}", mode: .common)
        #expect(result.output == "\\u{ZZ U+0041}")
        #expect(result.issues == [.invalidUnicodeEscape("\\u{ZZ U+0041}")])
    }

    @Test("Many unterminated candidates keep their fragments and recover a valid suffix")
    func repeatedUnterminatedCandidates() {
        for prefix in ["\\u{Z", "&#Z"] {
            let input = String(repeating: prefix, count: 4096) + "\\u0041"
            let result = UnicodeEscapeConverter.decode(input, mode: .broad)
            #expect(result.output == String(repeating: prefix, count: 4096) + "A")
            #expect(result.issues.count == 4096)
        }
    }
}
