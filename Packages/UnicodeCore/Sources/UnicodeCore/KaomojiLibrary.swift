import Foundation

public enum KaomojiKind: String, CaseIterable, Sendable {
    case all, single, multi
}

public enum KaomojiGroup: String, CaseIterable, Decodable, Sendable {
    case joy, sad, anger, reaction, love, greeting, action, daily, animal, nature, object, style

    // First three values are display names. Retain the original Japanese Web labels as aliases.
    fileprivate var names: [String] {
        switch self {
        case .joy: ["开心", "喜び", "Joy"]
        case .sad: ["难过", "悲しみ", "Sadness"]
        case .anger: ["生气", "怒り", "Anger"]
        case .reaction: ["惊讶与困惑", "驚きと戸惑い", "Reactions", "驚き・戸惑い"]
        case .love: ["喜欢与害羞", "好きと照れ", "Affection", "好き・照れ"]
        case .greeting: ["问候", "あいさつ", "Greetings"]
        case .action: ["动作", "動作", "Actions"]
        case .daily: ["日常", "暮らし", "Daily life"]
        case .animal: ["动物", "動物", "Animals"]
        case .nature: ["自然与节日", "自然と行事", "Nature & holidays", "自然・行事"]
        case .object: ["物品与符号", "物と記号", "Objects & symbols", "物・記号"]
        case .style: ["风格与角色", "テイストとキャラ", "Styles & characters", "テイスト・キャラ"]
        }
    }

    public func name(locale: Locale) -> String { names[locale.kaomojiIndex] }
}

private extension Locale {
    var kaomojiIndex: Int {
        switch identifier.prefix(2) {
        case "zh": 0
        case "ja": 1
        default: 2
        }
    }
}

// Matches keep a reference to their winning topic, not another copy of its index.
public final class KaomojiTopic: Identifiable, Decodable, Sendable, Hashable {
    public let id: String
    public let group: KaomojiGroup
    fileprivate let names: [String]
    fileprivate let terms: [String]
    fileprivate let ids: [Int]

    public func name(locale: Locale) -> String {
        let label = names[locale.kaomojiIndex]
        return label.replacingOccurrences(of: "・", with: label == "ねえ・ねっ" ? "、" : "と")
    }

    public static func == (lhs: KaomojiTopic, rhs: KaomojiTopic) -> Bool { lhs.id == rhs.id }
    public func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

public struct KaomojiMatch: Identifiable, Hashable, Sendable {
    public let id: Int
    public let topic: KaomojiTopic
}

public struct KaomojiSelection: Sendable {
    public let matches: [KaomojiMatch]
    // Includes secondary topics and ignores the current drill-down, matching the Web directory.
    public let availableTopics: [KaomojiTopic]
}

// IDs are assigned by the pinned Web build. Version the key if a future build reorders the corpus.
public enum KaomojiFavorites {
    public static let key = "host.kaomoji.favorites.v1"

    public static func decode(_ raw: String) -> Set<Int> {
        Set(raw.split(separator: ",").compactMap { Int($0) }.filter { $0 >= 0 })
    }

    public static func encode(_ ids: Set<Int>) -> String {
        ids.filter { $0 >= 0 }.sorted().map(String.init).joined(separator: ",")
    }
}

public struct KaomojiLibrary: Sendable {
    private struct Index: Decodable, Sendable {
        let topics: [KaomojiTopic]
        let tags: [String: [Int]]
        let lengths: [UInt16]
        let lines: [UInt8]
        let widths: [UInt8]
    }

    private let index: Index
    private let offsets: [Int]
    private let bodies: Data
    private let ordered: [KaomojiTopic]
    public var topics: [KaomojiTopic] { index.topics }

    private static func resource(_ name: String, _ ext: String) throws -> URL {
        #if SWIFT_PACKAGE
        let bundle = Bundle.module
        #else
        let bundle = Bundle.main
        #endif
        guard let url = bundle.url(forResource: name, withExtension: ext, subdirectory: "Kaomoji") else {
            throw CocoaError(.fileNoSuchFile)
        }
        return url
    }

    public static var notice: String? {
        try? String(contentsOf: resource("NOTICE", "txt"), encoding: .utf8)
    }

    /// Load on demand off the main actor. The UTF-8 pages stay file-backed until a card is read.
    public init() throws {
        let data = try Data(contentsOf: Self.resource("index", "json"))
        let index = try JSONDecoder().decode(Index.self, from: data)
        let bodies = try Data(contentsOf: Self.resource("faces", "txt"), options: .alwaysMapped)
        let valid = index.lengths.indices
        guard !valid.isEmpty, index.lines.count == valid.count, index.widths.count == valid.count,
              index.topics.allSatisfy({ $0.names.count == 3 && $0.ids.allSatisfy(valid.contains) }),
              index.tags.values.allSatisfy({ $0.allSatisfy(valid.contains) })
        else { throw CocoaError(.fileReadCorruptFile) }

        var offsets = [0]
        offsets.reserveCapacity(valid.count + 1)
        for length in index.lengths { offsets.append(offsets.last! + Int(length) + 1) }
        guard offsets.last == bodies.count else { throw CocoaError(.fileReadCorruptFile) }
        self.index = index
        self.offsets = offsets
        self.bodies = bodies
        let featured = ["smile", "cat", "happy", "hug", "cry", "rabbit", "angry", "good-night", "kiss", "dog", "heart", "thanks"]
        func rank(_ t: KaomojiTopic) -> Int { featured.firstIndex(of: t.id) ?? featured.count }
        self.ordered = index.topics.sorted { rank($0) < rank($1) }
    }

    public func text(for id: Int) -> String {
        guard index.lengths.indices.contains(id) else { return "" }
        return String(decoding: bodies[offsets[id]..<(offsets[id + 1] - 1)], as: UTF8.self)
    }

    public func lineCount(for id: Int) -> Int {
        index.lines.indices.contains(id) ? Int(index.lines[id]) : 0
    }

    public func width(for id: Int) -> Int {
        index.widths.indices.contains(id) ? Int(index.widths[id]) : 0
    }

    public func search(
        query: String = "", group: KaomojiGroup? = nil, topic: String? = nil,
        kind: KaomojiKind = .all, favorites: Set<Int>? = nil
    ) -> [KaomojiMatch] {
        selection(query: query, group: group, topic: topic, kind: kind, favorites: favorites).matches
    }

    public func selection(
        query: String = "", group: KaomojiGroup? = nil, topic: String? = nil,
        kind: KaomojiKind = .all, favorites: Set<Int>? = nil
    ) -> KaomojiSelection {
        var hits = [Bool](repeating: true, count: index.lengths.count)
        var ranks = [KaomojiTopic: Int]()
        let literal = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if !literal.isEmpty { search(literal, hits: &hits, ranks: &ranks) }
        if kind != .all || favorites != nil {
            for id in hits.indices where hits[id] {
                hits[id] = (kind == .all || (kind == .multi) == (index.lines[id] > 1)) &&
                    (favorites?.contains(id) ?? true)
            }
        }
        let available = topics.filter { $0.ids.contains { hits[$0] } }
        var candidates = ordered.filter { t in
            if let topic { return t.id == topic }
            return group == nil || group == t.group
        }
        if !ranks.isEmpty {
            candidates.sort { (ranks[$0] ?? 0) > (ranks[$1] ?? 0) }
        }

        // Assign each ID to the most relevant topic, then interleave those buckets in Web order.
        var buckets = [(topic: KaomojiTopic, ids: [Int])]()
        var count = 0
        for t in candidates {
            var ids = [Int]()
            for id in t.ids where hits[id] {
                ids.append(id)
                hits[id] = false
            }
            if !ids.isEmpty { buckets.append((t, ids)) }
            count += ids.count
        }
        var matches = [KaomojiMatch]()
        matches.reserveCapacity(count)
        var i = 0
        while !buckets.isEmpty {
            for bucket in buckets {
                matches.append(KaomojiMatch(id: bucket.ids[i], topic: bucket.topic))
            }
            i += 1
            buckets.removeAll { $0.ids.count == i }
        }
        return KaomojiSelection(matches: matches, availableTopics: available)
    }
}

private extension KaomojiLibrary {
    static func fold(_ raw: String) -> String {
        var result = ""
        for scalar in raw.precomposedStringWithCompatibilityMapping.lowercased().unicodeScalars {
            let code = scalar.value
            result.unicodeScalars.append((0x30a1...0x30f6).contains(code) ? Unicode.Scalar(code - 96)! : scalar)
        }
        return result
    }

    static let equivalents: [String: Set<String>] = {
        let synonyms = [
            "猫|小猫|猫猫|猫咪|喵|ねこ|にゃん|cat|cats|kitty|kitten",
            "うさぎ|兔子|兔兔|小兔子|兔|rabbit|bunny|rabbits",
            "狗狗|小狗|狗|犬|いぬ|dog|dogs|puppy",
            "可爱|萌|可愛|可愛い|かわいい|kawaii|cute|adorable",
            "高兴|开心|開心|快乐|嬉しい|うれしい|happy|happiness|glad",
            "生气|愤怒|发火|怒る|おこる|angry|mad",
            "笑脸|微笑|笑顔|えがお|smile|smiling",
            "哭|哭泣|流泪|泣く|なく|cry|crying|tears",
            "伤心|难过|悲伤|悲しい|かなしい|sad|sadness",
            "喜欢|喜欢你|爱你|好き|すき|love",
            "拥抱|抱抱|抱一抱|ハグ|ぎゅー|hug|hugs|hugging",
            "睡觉|睡眠|睡着|寝る|ねる|sleep|sleeping|asleep",
            "谢谢|感谢|谢谢你|ありがとう|感謝|thanks|thank|thx",
        ]
        var map = [String: Set<String>]()
        for aliases in synonyms {
            let words = Set(fold(aliases).split(separator: "|").map(String.init))
            for word in words { map[word] = words }
        }
        return map
    }()

    static func alphaNumeric(_ code: UInt8) -> Bool {
        (97...122).contains(code) || (48...57).contains(code)
    }

    func search(_ literal: String, hits: inout [Bool], ranks: inout [KaomojiTopic: Int]) {
        let tokens = Self.fold(literal).split(whereSeparator: \.isWhitespace).map(String.init)
        let phrase = tokens.joined(separator: " ")
        let words = Set(tokens)
        for word in words {
            var wordHits = [Bool](repeating: false, count: hits.count)
            let related = Self.equivalents[word]
            let english = word.utf8.allSatisfy(Self.alphaNumeric)
            func matches(_ alias: String) -> Bool {
                if let related { return related.contains(alias) }
                if !english { return alias.range(of: word, options: .literal) != nil }
                // Restrict English prefix matches to the start of each word.
                return alias.split(whereSeparator: { $0 == "-" || $0 == " " }).contains {
                    $0 == word || (word.utf8.count >= 3 && $0.hasPrefix(word))
                }
            }

            let groups = Set(KaomojiGroup.allCases.filter { $0.names.map(Self.fold).contains(where: matches) })
            for t in topics {
                let direct = t.terms.contains(where: matches)
                if !direct && !groups.contains(t.group) { continue }
                ranks[t, default: 0] += direct ? 2 : 1
                for id in t.ids { wordHits[id] = true }
            }
            for (tag, ids) in index.tags where matches(tag) {
                for id in ids { wordHits[id] = true }
            }
            // Intersect IDs, since two terms can be contributed by different topics.
            for id in hits.indices where !wordHits[id] { hits[id] = false }
        }
        if tokens.count > 1 {
            for t in topics where t.terms.contains(phrase) {
                ranks[t] = words.count * 2 + 1
                for id in t.ids { hits[id] = true }
            }
        }

        // Literal symbols match exact UTF-8 bytes, including whitespace, without loading 37k strings.
        guard Self.equivalents[phrase] == nil,
              !literal.lowercased().utf8.allSatisfy({ Self.alphaNumeric($0) || $0 == 32 || $0 == 45 || (9...13).contains($0) })
        else { return }
        let needle = Data(literal.utf8)
        var cursor = 0
        var id = 0
        while cursor < bodies.count,
              let found = bodies.range(of: needle, in: cursor..<bodies.count) {
            while offsets[id + 1] <= found.lowerBound { id += 1 }
            if found.upperBound < offsets[id + 1] { hits[id] = true }
            cursor = offsets[id + 1]
        }
    }
}
