import Foundation
import Testing
import UnicodeCore

@Suite(.serialized)
struct KaomojiTests {
    private static let corpus = Result { try KaomojiLibrary() }

    @Test("The offline catalog preserves all Web IDs, attribution and exact UTF-8 drawing metrics")
    func catalog() throws {
        let library = try Self.corpus.get()
        let notice = try #require(KaomojiLibrary.notice)
        #expect(notice.components(separatedBy: "MIT License").count == 3)
        #expect(notice.contains("kaomojiya-collection/kaomoji-collection"))
        #expect(notice.contains("kaomojikan/kaomoji-data"))
        #expect(Set(library.topics.map(\.group)).count == 12)
        #expect(library.topics.count == 547)
        let all = library.search()
        #expect(all.count == 37208)
        #expect(Set(all.map(\.id)) == Set(0..<37208))
        #expect(all.prefix(5).map(\.id) == [0, 733, 79, 8397, 1538])
        #expect(library.search(kind: .single).count == 37089)
        #expect(library.search(kind: .multi).count == 119)
        let texts = all.map { library.text(for: $0.id) }
        #expect(Set(texts.map { Data($0.utf8) }).count == 37208)
        let correct = zip(all, texts).allSatisfy { match, text in
            let lines = text.components(separatedBy: "\n")
            return library.lineCount(for: match.id) == lines.count &&
                library.width(for: match.id) == lines.map { $0.utf16.count }.max()
        }
        #expect(correct)
        #expect(library.text(for: -1).isEmpty)
        #expect(library.text(for: 37208).isEmpty)
    }

    @Test("Mixed languages, synonyms, full-width, kana and phrase ranking match Web")
    func search() throws {
        let library = try Self.corpus.get()
        for aliases in [
            ["猫", "小猫", "ねこ", "ネコ", "ｃａｔ", "Kitty", "猫 ﾈｺ CAT"],
            ["高兴", "开心", "嬉しい", "うれしい", "HAPPY", "开心 Ｈａｐｐｙ うれしい"],
            ["哭泣", "泣く", "crying"], ["抱抱", "ハグ", "hug"]
        ] {
            let base = library.search(query: aliases[0])
            #expect(!base.isEmpty)
            for word in aliases.dropFirst() {
                let equal = library.search(query: word) == base
                #expect(equal, "\(word)")
            }
        }
        for (query, count, multi, start) in [
            ("猫", 348, 38, [733, 5518, 33846, 34147, 37170]),
            ("猫 tea", 7, 7, [789, 797, 798, 799, 800]),
            ("Happy tears", 50, 0, [4065, 1538, 20852, 4066, 1597]),
            ("cute", 696, 46, [869, 824, 1634, 4236, 633]),
            ("mor", 113, 6, [791, 23223, 792, 6637, 793]),
            ("♡", 1866, 16, [19, 747, 116, 8398, 1691])
        ] {
            let hits = library.search(query: query)
            #expect(hits.count == count, "\(query)")
            #expect(hits.prefix(5).map(\.id) == start, "\(query)")
            #expect(hits.filter { library.lineCount(for: $0.id) > 1 }.count == multi)
        }
        #expect(library.search(query: "no-such-keyword-xyz").isEmpty)
        #expect(library.search(query: "happy tears").first?.topic.id == "happy-tears")
    }

    @Test("Topic and favorite filters retain secondary tags and leading spaces")
    func favorites() throws {
        let library = try Self.corpus.get()
        let cat = " /\\_/\\\n( o.o )\n > ^ <"
        #expect(library.text(for: 817) == cat)
        let other = try #require(library.search(query: "ฅ•ω•ฅ").first { library.text(for: $0.id) == "ฅ•ω•ฅ" })
        let saved: Set<Int> = [817, other.id]
        #expect(KaomojiFavorites.decode(KaomojiFavorites.encode(saved)) == saved)
        #expect(KaomojiFavorites.decode("817,-4,817,x,") == [817])
        #expect(library.search(favorites: []).isEmpty)
        let filtered = library.search(query: "kitten", group: .animal, topic: "cat", kind: .multi, favorites: saved)
        #expect(filtered.map(\.id) == [817])
        #expect(filtered.first?.topic.id == "cat")
        #expect(library.search(query: "猫", kind: .single, favorites: saved).map(\.id) == [other.id])
        let group = library.selection(query: "猫 tea", group: .animal)
        #expect(group.availableTopics.contains { $0.id == "cat" })
        #expect(group.availableTopics.contains { $0.id == "ocha" })
        #expect(group.matches.allSatisfy { $0.topic.group == .animal })
    }

    @Test("Phone and desktop layouts cover all positions and reproduce Web row offsets")
    func jump() throws {
        let library = try Self.corpus.get()
        let matches = library.search()
        for (width, rows, height) in [(288, 37208, 3876405), (358, 22149, 2310029), (728, 11071, 1157734), (760, 10771, 1126468)] {
            let layout = KaomojiLayout(matches: matches, library: library, width: width)
            #expect(layout.rows.count == rows)
            #expect(layout.height == height)
            #expect(layout.rows.first?.items.lowerBound == 0)
            #expect(layout.rows.last?.items.upperBound == matches.count)
            let covered = layout.rows.enumerated().allSatisfy { i, row in
                row.items.count >= 1 && row.items.count <= 4 &&
                    (i == 0 || layout.rows[i - 1].items.upperBound == row.items.lowerBound) &&
                    layout.row(atY: row.top + row.height - 1) == i &&
                    layout.row(containing: row.items.upperBound - 1) == i
            }
            #expect(covered)
        }
    }

    @Test("The compact keyboard reserves a star target and fits every line in a variable-height row")
    func keyboard() throws {
        let library = try Self.corpus.get()
        let matches = library.search()
        for width in [320, 390, 844] {
            let layout = KaomojiLayout(matches: matches, library: library, width: width, compact: true)
            #expect(layout.gap == 6)
            #expect(layout.rows.last?.items.upperBound == matches.count)
            let valid = layout.rows.enumerated().allSatisfy { i, row in
                let space = (width + layout.gap) / row.items.count
                return row.items.count <= 5 &&
                    (i == 0 || layout.rows[i - 1].items.upperBound == row.items.lowerBound) &&
                    row.items.allSatisfy { index in
                        let id = matches[index].id
                        return row.height >= max(48, library.lineCount(for: id) * 20 + 12) &&
                            (row.items.count == 1 || space >= library.width(for: id) * 8 + 52)
                    }
            }
            #expect(valid)
        }
    }
}
