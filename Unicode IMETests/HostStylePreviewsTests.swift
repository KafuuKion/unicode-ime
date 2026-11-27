import Foundation
import Testing
import UnicodeCore
@testable import Unicode_IME

@MainActor
struct HostStylePreviewsTests {
    private func expectScalars(_ actual: String, _ expected: String, sourceLocation: SourceLocation = #_sourceLocation) {
        #expect(actual.unicodeScalars.map(\.value) == expected.unicodeScalars.map(\.value), sourceLocation: sourceLocation)
    }

    @Test("Short catalog previews retain the complete input")
    func shortInput() {
        let previews = NativeStylePreviews()
        let input = "A👩🏽‍💻é漢"
        for style in TextStyle.hostDisplayOrder {
            expectScalars(previews.get(input, style: style), UnicodeTransformer.transform(input, style: style))
        }
        expectScalars(previews.get("", style: .sans), "")
    }

    @Test("Ordinary previews read the first 240 UTF-16 units; backwards previews read the final units")
    func headAndTail() {
        let previews = NativeStylePreviews()
        let input = String(repeating: "A", count: 250) + String(repeating: "B", count: 250)
        expectScalars(previews.get(input, style: .sans), UnicodeTransformer.transform(String(repeating: "A", count: 240), style: .sans))
        expectScalars(previews.get(input, style: .invertedBackwards), UnicodeTransformer.transform(String(repeating: "B", count: 240), style: .invertedBackwards))
        expectScalars(previews.get(input, style: .reversedBackwards), UnicodeTransformer.transform(String(repeating: "B", count: 240), style: .reversedBackwards))
        #expect(UnicodeTransformer.transform(input, style: .sans).unicodeScalars.count == 500)
    }

    @Test("Preview slices never replace a split supplementary scalar with U+FFFD")
    func surrogateBoundaries() {
        let previews = NativeStylePreviews()
        let headInput = String(repeating: "A", count: 239) + "😀" + String(repeating: "B", count: 250)
        expectScalars(previews.get(headInput, style: .sans), UnicodeTransformer.transform(String(repeating: "A", count: 239), style: .sans))
        let tailInput = String(repeating: "A", count: 250) + "😀" + String(repeating: "B", count: 239)
        expectScalars(previews.get(tailInput, style: .invertedBackwards), UnicodeTransformer.transform(String(repeating: "B", count: 239), style: .invertedBackwards))
        let exactLimit = String(repeating: "A", count: 238) + "😀"
        expectScalars(previews.get(exactLimit, style: .sans), UnicodeTransformer.transform(exactLimit, style: .sans))
    }

    @Test("Preview limits count UTF-16 units rather than whole graphemes")
    func utf16Limit() {
        let previews = NativeStylePreviews()
        let input = String(repeating: "A", count: 239) + "e\u{301}" + String(repeating: "Z", count: 250)
        expectScalars(previews.get(input, style: .sans), UnicodeTransformer.transform(String(repeating: "A", count: 239) + "e", style: .sans))
    }

    @Test("Cache invalidation distinguishes canonically equivalent inputs")
    func exactCacheInvalidation() {
        let previews = NativeStylePreviews()
        expectScalars(previews.get("é", style: .sans), "é")
        expectScalars(previews.get("e\u{301}", style: .sans), "𝖾\u{301}")
        expectScalars(previews.get("é", style: .sans), "é")
        expectScalars(previews.get("B", style: .sans), "𝖡")
        expectScalars(previews.get("B", style: .mathBold), "𝐁")
    }

    @Test("Large input produces bounded directory previews")
    func largeInput() {
        let previews = NativeStylePreviews()
        let input = String(repeating: "A", count: 1_048_576)
        for style in TextStyle.hostDisplayOrder {
            #expect(previews.get(input, style: style).unicodeScalars.count == 240)
        }
    }

    @Test("Draft replacement and undo preserve canonically equivalent scalar changes")
    func exactDraftReplacement() {
        let draft = DraftModel(text: "é")
        draft.replaceText(with: "e\u{301}", actionName: "Paste")
        expectScalars(draft.text, "e\u{301}")
        #expect(draft.undoManager.canUndo)
        draft.undoManager.undo()
        expectScalars(draft.text, "é")
        #expect(draft.undoManager.canRedo)
        draft.undoManager.redo()
        expectScalars(draft.text, "e\u{301}")
    }

    @Test("The copy command receives result changes with identical graphemes and different scalars")
    func exactSectionResultChange() {
        let before = SectionResult(output: "é", canCopy: true)
        let after = SectionResult(output: "e\u{301}", canCopy: true)
        #expect(before.output == after.output)
        #expect(before != after)
        #expect(after == SectionResult(output: "e\u{301}", canCopy: true))
    }
}
