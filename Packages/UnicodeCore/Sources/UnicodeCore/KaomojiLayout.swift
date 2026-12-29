/// Fixed coordinates let a scroll or slider jump render only the visible rows and a small buffer.
/// Match Web/src/kaomoji/rows.ts, including full-width drawings and variable-height rows.
public struct KaomojiLayout: Sendable {
    public struct Row: Sendable {
        public let items: Range<Int>
        public let top: Int
        public let height: Int
    }

    public let gap: Int
    public let rows: [Row]
    public let height: Int

    public init(matches: [KaomojiMatch], library: KaomojiLibrary, width: Int, compact: Bool = false) {
        gap = compact ? 6 : 10
        let space = max(0, width) + gap
        let columns = min(compact ? 5 : 4, max(1, space / 150))
        var rows = [Row]()
        rows.reserveCapacity(matches.count / columns)
        var start = 0, top = 0
        while start < matches.count {
            var limit = columns, lines = 1, end = start
            while end < matches.count && end - start < limit {
                let id = matches[end].id
                let width = library.width(for: id)
                let fit = max(1, space / (compact ? width * 8 + 52 : width * 9 + 28))
                if fit <= end - start { break }
                limit = min(limit, fit)
                lines = max(lines, library.lineCount(for: id))
                end += 1
            }
            let height = compact ? max(48, lines * 20 + 12) : (lines == 1 ? 94 : 64 + lines * 21)
            rows.append(Row(items: start..<end, top: top, height: height))
            top += height + gap
            start = end
        }
        self.rows = rows
        self.height = max(0, top - gap)
    }

    public func row(atY y: Int) -> Int { locate { $0.top <= y } }
    public func row(containing index: Int) -> Int { locate { $0.items.lowerBound <= index } }

    private func locate(_ before: (Row) -> Bool) -> Int {
        var lo = 0, hi = rows.count
        while lo + 1 < hi {
            let mid = (lo + hi) / 2
            if before(rows[mid]) { lo = mid } else { hi = mid }
        }
        return lo
    }
}
