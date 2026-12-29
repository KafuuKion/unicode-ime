import Foundation

public enum HanRegion: String, CaseIterable, Sendable {
    case cn, tw, hk, jp, kr
}

public enum HanConverter {
    public static var notice: String? {
        #if SWIFT_PACKAGE
        let bundle = Bundle.module
        #else
        let bundle = Bundle.main
        #endif
        guard let url = bundle.url(forResource: "OpenCC-LICENSE", withExtension: "txt", subdirectory: "HanConversion") else {
            return nil
        }
        return try? String(contentsOf: url, encoding: .utf8)
    }

    public static func supportsRegionalTerms(from: HanRegion, to: HanRegion) -> Bool {
        from != to && routes.regionalTerms[routeKey(from, to)] != nil
    }

    public static func convert(
        _ input: String,
        from: HanRegion,
        to: HanRegion,
        regionalTerms: Bool = false
    ) -> String {
        guard from != to, !input.isEmpty else { return input }
        let regionalStages = regionalTerms ? routes.regionalTerms[routeKey(from, to)] : nil
        let route = regionalStages ?? (routes.from[from.rawValue]! + routes.to[to.rawValue]!)
        return route.reduce(input) { result, id in
            stageCache.stage(for: id).apply(to: result)
        }
    }

    private static func routeKey(_ from: HanRegion, _ to: HanRegion) -> String {
        "\(from.rawValue)>\(to.rawValue)"
    }

    private static let routes = load(Routes.self, resource: "routes")
    private static let stageCache = StageCache()

    private struct Routes: Decodable, Sendable {
        let from: [String: [String]]
        let to: [String: [String]]
        let regionalTerms: [String: [String]]
    }

    private static func load<Value: Decodable>(_ type: Value.Type, resource: String) -> Value {
        #if SWIFT_PACKAGE
        let bundle = Bundle.module
        #else
        let bundle = Bundle.main
        #endif
        guard let url = bundle.url(forResource: resource, withExtension: "json", subdirectory: "HanConversion") else {
            preconditionFailure("Missing bundled Han conversion data: \(resource)")
        }
        do {
            return try JSONDecoder().decode(type, from: Data(contentsOf: url))
        } catch {
            preconditionFailure("Invalid bundled Han conversion data in \(resource): \(error)")
        }
    }

    // All access to the cache is protected by the lock. Stages are immutable after decoding.
    private final class StageCache: @unchecked Sendable {
        private let lock = NSLock()
        private var stages: [String: Stage] = [:]

        func stage(for id: String) -> Stage {
            lock.withLock {
                if let cached = stages[id] { return cached }
                let stage = load(Stage.self, resource: id)
                stages[id] = stage
                return stage
            }
        }
    }

    private struct Stage: Decodable, Sendable {
        private struct Phrase: Sendable {
            let key: String
            let replacement: String
        }

        private var characters: [Unicode.Scalar: String] = [:]
        private var phrases: [Phrase] = []
        private var phraseRanges: [UInt64: Range<Int>] = [:]

        init(from decoder: any Decoder) throws {
            // Decode pairs individually so Swift's canonical String equality cannot merge Han keys.
            var entries = try decoder.unkeyedContainer()
            while !entries.isAtEnd {
                var entry = try entries.nestedUnkeyedContainer()
                let key = try entry.decode(String.self)
                let replacement = try entry.decode(String.self)
                let scalars = key.unicodeScalars
                guard let first = scalars.first, entry.isAtEnd else {
                    throw DecodingError.dataCorruptedError(in: entry, debugDescription: "Invalid Han conversion entry")
                }
                let secondIndex = scalars.index(after: scalars.startIndex)
                if secondIndex == scalars.endIndex {
                    characters[first] = replacement
                    continue
                }
                // Generated entries are scalar-sorted. Keep each two-scalar prefix in a contiguous range.
                let prefix = Self.prefix(first, scalars[secondIndex])
                let index = phrases.count
                let range = phraseRanges[prefix] ?? index..<index
                guard range.upperBound == index else {
                    throw DecodingError.dataCorruptedError(in: entry, debugDescription: "Unsorted Han conversion entries")
                }
                phraseRanges[prefix] = range.lowerBound..<(index + 1)
                phrases.append(Phrase(key: key, replacement: replacement))
            }
        }

        func apply(to input: String) -> String {
            let scalars = Array(input.unicodeScalars)
            var output = ""
            output.reserveCapacity(input.utf8.count)
            var index = 0
            while index < scalars.count {
                let scalar = scalars[index]
                // Preserve the base of every variation sequence, including within a phrase.
                if Self.hasFollowingVariationSelector(in: scalars, at: index) {
                    output.unicodeScalars.append(scalar)
                    index += 1
                    continue
                }

                if let match = longestPhrase(in: scalars, at: index) {
                    output.append(match.replacement)
                    index = match.end
                    continue
                }
                if let replacement = characters[scalar] {
                    output.append(replacement)
                } else {
                    output.unicodeScalars.append(scalar)
                }
                index += 1
            }
            return output
        }

        private func longestPhrase(in scalars: [Unicode.Scalar], at index: Int) -> (replacement: String, end: Int)? {
            let second = index + 1
            guard second < scalars.count,
                  !Self.hasFollowingVariationSelector(in: scalars, at: second),
                  let range = phraseRanges[Self.prefix(scalars[index], scalars[second])] else { return nil }

            var best: (replacement: String, end: Int)?
            for candidate in phrases[range] {
                var next = second + 1
                var matched = true
                for scalar in candidate.key.unicodeScalars.dropFirst(2) {
                    guard next < scalars.count, scalars[next] == scalar,
                          !Self.hasFollowingVariationSelector(in: scalars, at: next) else {
                        matched = false
                        break
                    }
                    next += 1
                }
                if matched, next > (best?.end ?? second) {
                    best = (candidate.replacement, next)
                }
            }
            return best
        }

        private static func prefix(_ first: Unicode.Scalar, _ second: Unicode.Scalar) -> UInt64 {
            (UInt64(first.value) << 21) | UInt64(second.value)
        }

        private static func hasFollowingVariationSelector(in scalars: [Unicode.Scalar], at index: Int) -> Bool {
            guard index + 1 < scalars.count else { return false }
            let value = scalars[index + 1].value
            return (0x180B...0x180D).contains(value) || value == 0x180F
                || (0xFE00...0xFE0F).contains(value) || (0xE0100...0xE01EF).contains(value)
        }
    }
}
