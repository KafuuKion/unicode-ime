import UnicodeCore

/// Bounded text for catalog rows only. Full Result, Copy and Replace always use
/// UnicodeTransformer directly with the complete target text.
final class NativeStylePreviews {
    private static let previewUTF16Units = 240
    private var source: String?
    private var head = ""
    private var tail = ""
    private var cache: [TextStyle: String] = [:]

    func get(_ text: String, style: TextStyle) -> String {
        if !matchesSource(text) {
            reset(text)
        }
        if let cached = cache[style] { return cached }
        let backwards = style == .invertedBackwards || style == .reversedBackwards
        let value = UnicodeTransformer.transform(backwards ? tail : head, style: style)
        cache[style] = value
        return value
    }

    private func matchesSource(_ text: String) -> Bool {
        guard let source, source.utf8.count == text.utf8.count else { return false }
        // Both buffers are borrowed simultaneously, so equal addresses identify the same immutable storage.
        // Equal graphemes alone do not suffice: canonically equivalent spellings must keep their original scalars.
        let sameStorage = source.utf8.withContiguousStorageIfAvailable { left in
            text.utf8.withContiguousStorageIfAvailable { right in
                left.count == right.count && left.baseAddress == right.baseAddress
            } ?? false
        } ?? false
        return sameStorage || source.utf8.elementsEqual(text.utf8)
    }

    private func reset(_ text: String) {
        source = text
        cache.removeAll(keepingCapacity: true)
        let units = text.utf16
        guard units.count > Self.previewUTF16Units else {
            head = text
            tail = text
            return
        }
        var end = units.index(units.startIndex, offsetBy: Self.previewUTF16Units)
        let last = units.index(before: end)
        if (0xD800...0xDBFF).contains(units[last]) { end = last }
        var start = units.index(units.endIndex, offsetBy: -Self.previewUTF16Units)
        if (0xDC00...0xDFFF).contains(units[start]) { start = units.index(after: start) }
        head = String(decoding: units[..<end], as: UTF16.self)
        tail = String(decoding: units[start...], as: UTF16.self)
    }
}
