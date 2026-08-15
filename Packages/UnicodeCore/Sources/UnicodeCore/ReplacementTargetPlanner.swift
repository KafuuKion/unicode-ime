import NaturalLanguage

/// Text exposed by an editor around its current selection or insertion point.
public struct DocumentContext: Equatable, Sendable {
    public let selectedText: String?
    public let textBeforeCursor: String?
    public let textAfterCursor: String?

    public init(
        selectedText: String? = nil,
        textBeforeCursor: String? = nil,
        textAfterCursor: String? = nil
    ) {
        self.selectedText = selectedText
        self.textBeforeCursor = textBeforeCursor
        self.textAfterCursor = textAfterCursor
    }
}

/// The document region a replacement plan applies to.
public enum ReplacementTarget: Equatable, Sendable {
    case selection
    case sentence(charactersBeforeCursor: Int, charactersAfterCursor: Int)
    case availableField(charactersBeforeCursor: Int, charactersAfterCursor: Int)
}

/// A source string and document target ready for transformation and replacement.
public struct ReplacementPlan: Equatable, Sendable {
    public let sourceText: String
    public let target: ReplacementTarget
    public let requiresConfirmation: Bool

    public init(
        sourceText: String,
        target: ReplacementTarget,
        requiresConfirmation: Bool
    ) {
        self.sourceText = sourceText
        self.target = target
        self.requiresConfirmation = requiresConfirmation
    }
}

/// Why replacement planning could not produce a target.
public enum ReplacementPlanUnavailableReason: Equatable, Sendable {
    case contextUnavailable
    case noText
}

/// The explicit outcome of replacement-target planning.
public enum ReplacementPlanResult: Equatable, Sendable {
    case plan(ReplacementPlan)
    case unavailable(ReplacementPlanUnavailableReason)
}

/// Selects the safest transformable region exposed by an editor.
public enum ReplacementTargetPlanner {
    /// Plans selection, current-sentence, or confirmed available-field replacement in that order.
    public static func plan(for context: DocumentContext) -> ReplacementPlanResult {
        if let selectedText = context.selectedText, !selectedText.isEmpty {
            return .plan(
                ReplacementPlan(
                    sourceText: selectedText,
                    target: .selection,
                    requiresConfirmation: false
                )
            )
        }

        guard context.textBeforeCursor != nil || context.textAfterCursor != nil else {
            return .unavailable(.contextUnavailable)
        }

        let before = context.textBeforeCursor ?? ""
        let after = context.textAfterCursor ?? ""
        let text = before + after
        guard !text.isEmpty else {
            return .unavailable(.noText)
        }

        let characters = Array(text)
        let cursorOffset = before.count

        let sentenceRange: Range<Int>?
        if #available(macOS 10.14, iOS 12.0, tvOS 12.0, watchOS 5.0, *) {
            sentenceRange = tokenizedSentenceRange(
                in: text,
                characters: characters,
                cursorOffset: cursorOffset
            )
        } else {
            sentenceRange = nil
        }

        if let range = sentenceRange
            ?? punctuationSentenceRange(characters: characters, cursorOffset: cursorOffset) {
            return .plan(
                ReplacementPlan(
                    sourceText: String(characters[range]),
                    target: .sentence(
                        charactersBeforeCursor: cursorOffset - range.lowerBound,
                        charactersAfterCursor: range.upperBound - cursorOffset
                    ),
                    requiresConfirmation: false
                )
            )
        }

        return .plan(
            ReplacementPlan(
                sourceText: text,
                target: .availableField(
                    charactersBeforeCursor: before.count,
                    charactersAfterCursor: after.count
                ),
                requiresConfirmation: true
            )
        )
    }

    @available(macOS 10.14, iOS 12.0, tvOS 12.0, watchOS 5.0, *)
    private static func tokenizedSentenceRange(
        in text: String,
        characters: [Character],
        cursorOffset: Int
    ) -> Range<Int>? {
        let tokenizer = NLTokenizer(unit: .sentence)
        tokenizer.string = text

        var containingRange: Range<Int>?
        var rangeEndingAtCursor: Range<Int>?
        tokenizer.enumerateTokens(in: text.startIndex..<text.endIndex) { range, _ in
            let lowerBound = text.distance(from: text.startIndex, to: range.lowerBound)
            let upperBound = text.distance(from: text.startIndex, to: range.upperBound)
            let trimmedRange = trimWhitespace(
                lowerBound..<upperBound,
                in: characters
            )

            guard !trimmedRange.isEmpty else {
                return true
            }

            if trimmedRange.lowerBound <= cursorOffset && cursorOffset < trimmedRange.upperBound {
                containingRange = trimmedRange
                return false
            }
            if trimmedRange.upperBound == cursorOffset {
                rangeEndingAtCursor = trimmedRange
            }
            return true
        }

        return containingRange ?? rangeEndingAtCursor
    }

    private static func punctuationSentenceRange(
        characters: [Character],
        cursorOffset: Int
    ) -> Range<Int>? {
        var sentenceEnds: [Int] = []
        var index = 0

        while index < characters.count {
            guard isSentenceTerminator(characters[index]) else {
                index += 1
                continue
            }

            var end = index + 1
            while end < characters.count && isSentenceTerminator(characters[end]) {
                end += 1
            }
            while end < characters.count && isClosingPunctuation(characters[end]) {
                end += 1
            }
            sentenceEnds.append(end)
            index = end
        }

        let start = sentenceEnds.last(where: { $0 <= cursorOffset }) ?? 0
        guard let end = sentenceEnds.first(where: { $0 > cursorOffset })
                ?? (cursorOffset == characters.count ? sentenceEnds.last : nil) else {
            return nil
        }

        return trimWhitespace(start..<end, in: characters).nonemptyContaining(cursorOffset)
    }

    private static func trimWhitespace(
        _ range: Range<Int>,
        in characters: [Character]
    ) -> Range<Int> {
        var lowerBound = range.lowerBound
        var upperBound = range.upperBound

        while lowerBound < upperBound && characters[lowerBound].isWhitespace {
            lowerBound += 1
        }
        while lowerBound < upperBound && characters[upperBound - 1].isWhitespace {
            upperBound -= 1
        }
        return lowerBound..<upperBound
    }

    private static func isSentenceTerminator(_ character: Character) -> Bool {
        switch character {
        case ".", "!", "?", "…", "。", "！", "？": true
        default: false
        }
    }

    private static func isClosingPunctuation(_ character: Character) -> Bool {
        switch character {
        case "\"", "'", "”", "’", ")", "]", "}", "」", "』", "】", "》", "〉": true
        default: false
        }
    }
}

private extension Range where Bound == Int {
    func nonemptyContaining(_ offset: Int) -> Self? {
        guard !isEmpty, lowerBound <= offset, offset <= upperBound else { return nil }
        return self
    }
}
