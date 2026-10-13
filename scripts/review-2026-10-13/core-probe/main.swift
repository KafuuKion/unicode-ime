import Foundation

func showEscape(_ input: String, mode: UnicodeEscapeMode = .common) {
    let result = UnicodeEscapeConverter.decode(input, mode: mode)
    print("escape input=\(String(reflecting: input)) output=\(String(reflecting: result.output)) issues=\(result.issues.count)")
}

for input in ["\\u{Z \\u{41}", "\\uZZ\\u0041", "\\u{000000000041}"] { showEscape(input) }
showEscape("&#Z &#65;", mode: .broad)
for pattern in ["\\u{Z", "&#Z"] {
    for repetitions in [2000, 4000, 8000, 16000] {
        let input = String(repeating: pattern, count: repetitions)
        let start = ProcessInfo.processInfo.systemUptime
        let result = UnicodeEscapeConverter.decode(input, mode: .broad)
        let duration = ProcessInfo.processInfo.systemUptime - start
        print("benchmark pattern=\(String(reflecting: pattern)) bytes=\(input.utf8.count) seconds=\(duration) issues=\(result.issues.count)")
    }
}
for input in ["1234", "example.123", "1.2.3.4", "1.2.3", "001.002.003.004", "1.2.3.0x4", "faß.de", "\u{200D}.com", "a\u{200D}b.com", "क्\u{200D}ष.com", "نامه\u{200C}ای.com", "aא.com", "😀.com"] {
    do { print("IDN input=\(String(reflecting: input)) output=\(String(reflecting: try IDNConverter.encode(input)))") }
    catch { print("IDN input=\(String(reflecting: input)) error=\(String(reflecting: error))") }
}
for input in ["?", "\"", ";", "a? b", "12aB", "12a", "12AB"] {
    let encoded = BrailleCodec.encode(input)
    print("braille input=\(String(reflecting: input)) encoded=\(String(reflecting: encoded)) decoded=\(String(reflecting: BrailleCodec.decode(encoded)))")
}
