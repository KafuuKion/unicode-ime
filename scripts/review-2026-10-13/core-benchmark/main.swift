import Foundation

let megabyte = 1_048_576
let unit = "Abcdefghijklmnopqrstuvwxyz 0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ. "
let input = String(String(repeating: unit, count: megabyte / unit.utf8.count + 1).prefix(megabyte))
print("Swift UnicodeCore micro benchmark; optimized swiftc -O; inputBytes=\(input.utf8.count); styles=\(TextStyle.allCases.count)")
print("OS=\(ProcessInfo.processInfo.operatingSystemVersionString); processorCount=\(ProcessInfo.processInfo.processorCount)")

func timed(_ label: String, operation: () -> Int) {
    let start = ProcessInfo.processInfo.systemUptime
    let count = operation()
    let duration = ProcessInfo.processInfo.systemUptime - start
    print("\(label) seconds=\(duration) outputBytes=\(count)")
    fflush(stdout)
}

// Warm static mapping tables and random mark tables on a short string.
for style in TextStyle.allCases { _ = UnicodeTransformer.transform("Hello 123", style: style) }
_ = UnicodeTransformer.applyZalgo("abc", count: 3, placement: .both, skipWhitespace: false, seed: 123)

timed("all_styles_full_input") {
    TextStyle.allCases.reduce(0) { count, style in count + UnicodeTransformer.transform(input, style: style).utf8.count }
}
timed("all_styles_80_grapheme_preview") {
    let preview = String(input.prefix(80))
    return TextStyle.allCases.reduce(0) { count, style in count + UnicodeTransformer.transform(preview, style: style).utf8.count }
}
timed("zalgo_once_count3_both_seed123") {
    UnicodeTransformer.applyZalgo(input, count: 3, placement: .both, skipWhitespace: false, seed: 123).utf8.count
}
timed("zalgo_same_parameters_three_computations") {
    (0..<3).reduce(0) { count, _ in count + UnicodeTransformer.applyZalgo(input, count: 3, placement: .both, skipWhitespace: false, seed: 123).utf8.count }
}
