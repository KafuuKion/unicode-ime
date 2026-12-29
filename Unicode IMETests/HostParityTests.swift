import Foundation
import Testing
import UnicodeCore
@testable import Unicode_IME

@MainActor
struct HostParityTests {
    @Test("Only committed edits up to 1 KiB of UTF-8 are restored")
    func savesCompletedInput() throws {
        let name = "com.kafuukion.Unicode-IME.test.\(UUID().uuidString)"
        let store = try #require(UserDefaults(suiteName: name))
        defer { store.removePersistentDomain(forName: name) }
        let draft = DraftModel(storage: store)
        #expect(draft.text == "Unicode IME")
        let max = String(repeating: "🍎", count: 256)
        draft.replaceText(with: max, actionName: "Edit")
        #expect(store.object(forKey: DraftModel.savedKey) == nil)
        draft.finishEditing()
        #expect(DraftModel(storage: store).text == max)
        draft.replaceText(with: max + "x", actionName: "Edit")
        draft.finishEditing()
        #expect(draft.text == max + "x")
        #expect(store.object(forKey: DraftModel.savedKey) == nil)
        draft.replaceText(with: "e\u{301}", actionName: "Edit")
        draft.finishEditing()
        #expect(DraftModel(storage: store).text.utf8.elementsEqual("e\u{301}".utf8))
        draft.replaceText(with: "Automatic paste", actionName: "Paste", fromClipboard: true)
        draft.finishEditing()
        #expect(DraftModel(storage: store).text.utf8.elementsEqual("e\u{301}".utf8))
        draft.replaceText(with: "", actionName: "Clear")
        draft.finishEditing()
        #expect(DraftModel(storage: store).text == "Unicode IME")
    }

    @Test("Style memory includes the replacement target and the reconstructed whole input")
    func exactRestore() {
        let draft = DraftModel(text: "雪 aBc!")
        let letters = UnicodeTransformer.transform("aBc", style: .squared)
        let replaced = "雪 \(letters)!"
        draft.rememberStyle(letters, original: "aBc", replacingIn: replaced)
        draft.replaceText(with: replaced, actionName: "Replace")
        #expect(draft.restored(letters) == "aBc")
        #expect(draft.restored(replaced) == "雪 aBc!")
        #expect(DraftModel(text: replaced).restored(replaced) == "雪 ABC!")
        draft.restoreSource = .style(.squared)
        #expect(draft.restored(letters) == "ABC")
        draft.restoreSource = .auto
        draft.rememberStyle("é", original: "X")
        #expect(draft.restored("e\u{301}").utf8.elementsEqual("e\u{301}".utf8))
        #expect(draft.restored("é") == "X")
    }

    @Test("Restore previews read the end for a backwards source")
    func backwardsPreview() {
        let original = String(repeating: "a", count: 256) + "123"
        let styled = UnicodeTransformer.transform(original, style: .invertedBackwards)
        let draft = DraftModel(text: styled)
        draft.restoreSource = .style(.invertedBackwards)
        #expect(draft.restored(styled, preview: true) == String(draft.restored(styled).prefix(240)))
    }

    @Test("Licenses and the five page roles remain available offline")
    func credits() {
        #expect(FeatureSection.allCases.count == 5)
        #expect(FeatureSection.allCases.filter(\.isEditor) == [.textStyles, .transformations, .encodeDecode])
        #expect(FeatureSection.allCases.filter(\.hasRestore) == [.textStyles, .transformations])
        #expect(KaomojiLibrary.notice?.contains("MIT") == true)
        #expect(HanConverter.notice?.contains("Apache License") == true)
        #expect(HanConverter.notice?.contains("Unicode, Inc.") == true)
    }
}
