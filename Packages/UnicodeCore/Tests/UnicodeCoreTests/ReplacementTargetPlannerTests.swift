import Testing
@testable import UnicodeCore

struct ReplacementTargetPlannerTests {
    @Test("A nonempty selection takes precedence over surrounding context")
    func selectionPrecedence() {
        let result = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                selectedText: "chosen 👩🏽‍💻",
                textBeforeCursor: "First. Current ",
                textAfterCursor: "sentence. Last."
            )
        )

        #expect(
            result == .plan(
                ReplacementPlan(
                    sourceText: "chosen 👩🏽‍💻",
                    target: .selection,
                    requiresConfirmation: false
                )
            )
        )
    }

    @Test("European text targets the sentence containing the cursor")
    func europeanSentence() {
        let result = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                textBeforeCursor: "First sentence. Current ",
                textAfterCursor: "sentence! Last sentence."
            )
        )

        #expect(
            result == sentencePlan(
                "Current sentence!",
                charactersBeforeCursor: 8,
                charactersAfterCursor: 9
            )
        )
    }

    @Test("Simplified and Traditional Chinese target ideographic sentences")
    func cjkSentences() {
        let simplified = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                textBeforeCursor: "前文。今天天",
                textAfterCursor: "气很好。后文。"
            )
        )
        let traditional = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                textBeforeCursor: "前文。這是繁",
                textAfterCursor: "體中文。後文。"
            )
        )

        #expect(
            simplified == sentencePlan(
                "今天天气很好。",
                charactersBeforeCursor: 3,
                charactersAfterCursor: 4
            )
        )
        #expect(
            traditional == sentencePlan(
                "這是繁體中文。",
                charactersBeforeCursor: 3,
                charactersAfterCursor: 4
            )
        )
    }

    @Test("Japanese text targets the sentence containing the cursor")
    func japaneseSentence() {
        let result = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                textBeforeCursor: "最初です。今日は",
                textAfterCursor: "晴れです。次です。"
            )
        )

        #expect(
            result == sentencePlan(
                "今日は晴れです。",
                charactersBeforeCursor: 3,
                charactersAfterCursor: 5
            )
        )
    }

    @Test("Korean text targets the sentence containing the cursor")
    func koreanSentence() {
        let result = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                textBeforeCursor: "첫 문장입니다. 오늘은 ",
                textAfterCursor: "맑아요. 다음 문장입니다."
            )
        )

        #expect(
            result == sentencePlan(
                "오늘은 맑아요.",
                charactersBeforeCursor: 4,
                charactersAfterCursor: 4
            )
        )
    }

    @Test("Mixed text uses extended-grapheme Character counts")
    func mixedSentenceCharacterCounts() {
        let result = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                textBeforeCursor: "Intro. Hi 👩🏽‍💻世",
                textAfterCursor: "界와 친구예요。Outro."
            )
        )

        #expect(
            result == sentencePlan(
                "Hi 👩🏽‍💻世界와 친구예요。",
                charactersBeforeCursor: 5,
                charactersAfterCursor: 8
            )
        )
    }

    @Test("An unfinished current sentence remains the sentence target")
    func unfinishedSentence() {
        let result = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                textBeforeCursor: "First sentence. Current ",
                textAfterCursor: "sentence"
            )
        )

        #expect(
            result == sentencePlan(
                "Current sentence",
                charactersBeforeCursor: 8,
                charactersAfterCursor: 8
            )
        )
    }

    @Test("Available field fallback requires confirmation when the cursor is between sentences")
    func availableFieldRequiresConfirmation() {
        let result = ReplacementTargetPlanner.plan(
            for: DocumentContext(
                selectedText: "",
                textBeforeCursor: "First sentence. ",
                textAfterCursor: " Next sentence."
            )
        )

        #expect(
            result == .plan(
                ReplacementPlan(
                    sourceText: "First sentence.  Next sentence.",
                    target: .availableField(
                        charactersBeforeCursor: 16,
                        charactersAfterCursor: 15
                    ),
                    requiresConfirmation: true
                )
            )
        )
    }

    @Test("Absent and empty context return explicit unavailable results")
    func unavailableContext() {
        #expect(
            ReplacementTargetPlanner.plan(for: DocumentContext())
                == .unavailable(.contextUnavailable)
        )
        #expect(
            ReplacementTargetPlanner.plan(
                for: DocumentContext(textBeforeCursor: "", textAfterCursor: "")
            ) == .unavailable(.noText)
        )
    }

    private func sentencePlan(
        _ sourceText: String,
        charactersBeforeCursor: Int,
        charactersAfterCursor: Int
    ) -> ReplacementPlanResult {
        .plan(
            ReplacementPlan(
                sourceText: sourceText,
                target: .sentence(
                    charactersBeforeCursor: charactersBeforeCursor,
                    charactersAfterCursor: charactersAfterCursor
                ),
                requiresConfirmation: false
            )
        )
    }
}
