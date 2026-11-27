from pathlib import Path
import argparse
import ast
import subprocess
import tempfile
import plistlib
import shutil

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("--output-directory", type=Path, default=Path(__file__).resolve().parent)
evidence = parser.parse_args().output_directory
evidence.mkdir(parents=True, exist_ok=True)
build = Path(tempfile.mkdtemp(prefix="unicode-keyboard-implementation-"))

# Reuse the audited fake document model without executing the old review script.
review_tree = ast.parse((root / "scripts/review-2026-10-13/keyboard-state-probe.py").read_text())
mocks = next(ast.literal_eval(node.value) for node in review_tree.body if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id == "mocks" for target in node.targets))
mocks = mocks.replace("import UnicodeCore\n", "")
mocks = mocks.replace("var selectedText: String? { get }", "var documentIdentifier: UUID { get }\n    var selectedText: String? { get }")
mocks = mocks.replace('var text = ""', 'var documentIdentifier = UUID()\n    var text = ""')
(build / "Mocks.swift").write_text(mocks)

copied = []
for name in ["KeyboardModels.swift", "KeyboardOperations.swift", "KeyboardDocumentProxy.swift", "KeyboardState.swift"]:
    source = (root / "Unicode IME Keyboard" / name).read_text()
    source = source.replace("import UIKit\n", "").replace("import SwiftUI\n", "").replace("import UnicodeCore\n", "")
    copy = build / name
    copy.write_text("import Foundation\n" + source)
    copied.append(copy)

preview_source = (root / "Shared/NativeStylePreviews.swift").read_text().replace("import UnicodeCore\n", "")
preview_copy = build / "NativeStylePreviews.swift"
preview_copy.write_text(preview_source)
copied.append(preview_copy)

localization_bundle = build / "KeyboardLocalization.bundle"
resources = localization_bundle / "Contents/Resources"
resources.mkdir(parents=True)
(localization_bundle / "Contents/Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": "com.example.KeyboardLocalization", "CFBundleDevelopmentRegion": "en", "CFBundlePackageType": "BNDL"}))
for locale in ["zh-Hans", "ja"]:
    target = resources / f"{locale}.lproj"
    target.mkdir()
    shutil.copyfile(root / "Unicode IME Keyboard" / f"{locale}.lproj/Localizable.strings", target / "Localizable.strings")

(build / "Probe.swift").write_text(r'''
import Foundation

@main struct Probe {
    @MainActor static func main() async {
        let suite = "keyboard-implementation-" + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        var failures = 0
        var checks = 0

        func expect(_ condition: Bool, _ name: String) {
            checks += 1
            if !condition { failures += 1 }
            print("\(condition ? "PASS" : "FAIL"): \(name)")
        }

        func makeState(_ document: FakeDocumentProxy) -> KeyboardState {
            KeyboardState(proxy: KeyboardDocumentProxy(proxy: document), defaults: defaults)
        }

        let defaultDocument = FakeDocumentProxy()
        let defaultState = makeState(defaultDocument)
        expect(defaultState.zalgoCount == 3 && defaultState.zalgoPlacement == .both && !defaultState.zalgoSkipWhitespace, "Fresh keyboard Zalgo defaults match Web")
        expect(defaultState.interleaveCharacter == .space && defaultState.interleavePosition == .betweenAll && defaultState.customInterleave.isEmpty, "Fresh keyboard interleave defaults match Web")
        expect(defaultState.combiningEffect == .overline, "Fresh keyboard overlay defaults match Web")
        expect(defaultState.hanSourceRegion == .cn && defaultState.hanTargetRegion == .tw && !defaultState.convertsHanRegionalTerms, "Fresh keyboard Han conversion defaults to Mainland China to Taiwan without regional terms")
        expect(defaultState.escapeFormat == .utf16 && defaultState.escapeMode == .common, "Fresh keyboard escape defaults match Web")
        expect(defaultState.dakutenCategories == [.lettersKanaHanNumbers, .punctuationAndSymbols, .emoji], "Fresh keyboard dakuten defaults match Web")

        func prepareConfirmation(_ state: KeyboardState, _ document: FakeDocumentProxy) {
            document.setDocument("old ")
            state.selectOperation(.style(.sansBold))
            state.applyActiveOperation()
        }

        // Unchanged field, text and cursor still permit the reviewed replacement.
        let unchangedDocument = FakeDocumentProxy()
        let unchangedState = makeState(unchangedDocument)
        prepareConfirmation(unchangedState, unchangedDocument)
        expect(unchangedState.fieldConfirmation != nil, "Field preview is created")
        expect(unchangedState.fieldConfirmation?.documentIdentifier == unchangedDocument.documentIdentifier, "Preview captures document identifier")
        expect(unchangedState.fieldConfirmation?.context == unchangedState.proxy.context, "Preview captures original context")
        unchangedState.confirmFieldReplacement()
        expect(unchangedDocument.text == UnicodeTransformer.transform("old ", style: .sansBold), "Unchanged preview applies successfully")
        expect(unchangedState.lastSuccessfulOperation == .style(.sansBold), "Valid confirmation records successful operation")
        expect(unchangedState.fieldConfirmation == nil, "Successful confirmation is cleared")

        // Reject changed text even if the host does not send textDidChange first.
        let changedDocument = FakeDocumentProxy()
        let changedState = makeState(changedDocument)
        prepareConfirmation(changedState, changedDocument)
        changedDocument.setDocument("DO NOT TOUCH ")
        let changedBefore = changedDocument.text
        changedState.confirmFieldReplacement()
        expect(changedDocument.text == changedBefore && changedDocument.deletionCount == 0, "Changed text is preserved without deletion")
        expect(changedState.fieldConfirmation == nil && changedState.lastSuccessfulOperation == nil, "Changed text cancels preview without marking success")
        expect(changedState.notice?.contains("Tap Apply again") == true, "Changed text prompts a new Apply")

        let scalarDocument = FakeDocumentProxy()
        let scalarState = makeState(scalarDocument)
        scalarState.selectOperation(.unicodeEscape(.encode(.utf16)))
        scalarDocument.setDocument("e\u{301} ")
        scalarState.applyActiveOperation()
        expect(scalarState.fieldConfirmation != nil, "Escape encoding previews the decomposed spelling")
        scalarDocument.setDocument("\u{e9} ")
        scalarState.confirmFieldReplacement()
        expect(scalarDocument.text.utf8.elementsEqual("\u{e9} ".utf8) && scalarDocument.deletionCount == 0, "A canonically equivalent edit invalidates confirmation without deletion")
        scalarState.applyActiveOperation()
        scalarDocument.setDocument("e\u{301} ")
        scalarState.refreshDocumentContext()
        expect(scalarState.fieldConfirmation == nil && scalarDocument.deletionCount == 0, "Context refresh dismisses a preview after an exact-scalar change")

        // Document identity matters even when exposed text and cursor are identical.
        let identityDocument = FakeDocumentProxy()
        let identityState = makeState(identityDocument)
        prepareConfirmation(identityState, identityDocument)
        identityDocument.documentIdentifier = UUID()
        identityState.confirmFieldReplacement()
        expect(identityDocument.text == "old " && identityDocument.deletionCount == 0, "Identical text in a different document is preserved")
        expect(identityState.notice?.contains("Tap Apply again") == true, "Changed document prompts a new Apply")

        let cursorDocument = FakeDocumentProxy()
        let cursorState = makeState(cursorDocument)
        prepareConfirmation(cursorState, cursorDocument)
        cursorDocument.cursor = 2
        cursorState.confirmFieldReplacement()
        expect(cursorDocument.text == "old " && cursorDocument.cursor == 2 && cursorDocument.deletionCount == 0, "Moved cursor is preserved without replacement")

        let selectionDocument = FakeDocumentProxy()
        let selectionState = makeState(selectionDocument)
        prepareConfirmation(selectionState, selectionDocument)
        selectionDocument.selectedText = "old"
        selectionState.confirmFieldReplacement()
        expect(selectionDocument.text == "old " && selectionDocument.deletionCount == 0, "Changed selection invalidates field preview")

        let refreshedDocument = FakeDocumentProxy()
        let refreshedState = makeState(refreshedDocument)
        prepareConfirmation(refreshedState, refreshedDocument)
        refreshedDocument.setDocument("new ")
        refreshedState.refreshDocumentContext()
        expect(refreshedState.fieldConfirmation == nil, "Context refresh proactively clears stale preview")
        refreshedState.confirmFieldReplacement()
        expect(refreshedDocument.text == "new " && refreshedDocument.deletionCount == 0, "Confirm after invalidation remains a no-op")

        // SwiftUI dismissals and explicit cancellation must not perform replacement.
        let canceledDocument = FakeDocumentProxy()
        let canceledState = makeState(canceledDocument)
        prepareConfirmation(canceledState, canceledDocument)
        canceledState.cancelFieldReplacement()
        canceledState.confirmFieldReplacement()
        expect(canceledDocument.text == "old " && canceledDocument.deletionCount == 0, "Canceled field preview cannot be applied")

        // Double tap starts from either automatic uppercase or manually unshifted state.
        let automaticDocument = FakeDocumentProxy()
        let automaticState = makeState(automaticDocument)
        automaticState.refreshDocumentContext()
        expect(automaticState.shiftState == .shifted, "Empty sentence begins automatically shifted")
        automaticState.toggleShift()
        expect(automaticState.shiftState == .off, "One Shift tap turns off automatic uppercase")
        automaticState.toggleShift()
        expect(automaticState.shiftState == .capsLocked, "Double Shift tap locks caps from automatic uppercase")
        automaticState.toggleShift()
        expect(automaticState.shiftState == .off, "One Shift tap unlocks caps")

        let manualDocument = FakeDocumentProxy()
        manualDocument.autocapitalizationType = .none
        let manualState = makeState(manualDocument)
        manualState.refreshDocumentContext()
        manualState.toggleShift()
        manualState.toggleShift()
        expect(manualState.shiftState == .capsLocked, "Double Shift tap locks caps from unshifted state")
        manualState.toggleShift()
        expect(manualState.shiftState == .off, "Manual caps lock still unlocks with one tap")

        let interruptedDocument = FakeDocumentProxy()
        interruptedDocument.autocapitalizationType = .none
        let interruptedState = makeState(interruptedDocument)
        interruptedState.toggleShift()
        interruptedState.handleKey(.character("a"))
        interruptedState.toggleShift()
        expect(interruptedState.shiftState == .shifted, "Typing between Shift taps does not enable caps lock")

        let slowDocument = FakeDocumentProxy()
        slowDocument.autocapitalizationType = .none
        let slowState = makeState(slowDocument)
        slowState.toggleShift()
        try? await Task.sleep(nanoseconds: 400_000_000)
        slowState.toggleShift()
        expect(slowState.shiftState == .off, "Separated Shift taps remain single taps")

        let optionDocument = FakeDocumentProxy()
        let optionState = makeState(optionDocument)
        optionState.layout = .option
        optionState.toggleShift()
        expect(optionState.layout == .optionShift, "Shift still selects Option Shift layer")
        optionState.toggleShift()
        expect(optionState.layout == .option, "Shift still returns to Option layer")

        // Cancellation stops timers without converting a canceled space press into typing.
        let canceledGestureDocument = FakeDocumentProxy()
        canceledGestureDocument.setDocument("keep")
        let canceledGestureState = makeState(canceledGestureDocument)
        canceledGestureState.startDeleteRepeat()
        canceledGestureState.beginSpaceGesture()
        canceledGestureState.cancelTransientInteractions()
        canceledGestureState.cancelTransientInteractions()
        canceledGestureState.endSpaceGesture()
        try? await Task.sleep(nanoseconds: 400_000_000)
        canceledGestureState.updateSpaceDrag(translation: -32)
        expect(canceledGestureDocument.text == "kee" && canceledGestureDocument.deletionCount == 1, "Immediate cancellation stops repeat and inserts no stray space")
        expect(canceledGestureDocument.cursor == 3, "Canceled space hold never moves the cursor")

        let heldDocument = FakeDocumentProxy()
        heldDocument.setDocument("word")
        let heldState = makeState(heldDocument)
        heldState.beginSpaceGesture()
        try? await Task.sleep(nanoseconds: 400_000_000)
        heldState.updateSpaceDrag(translation: -16)
        expect(heldDocument.cursor == 3, "Active long space press still moves the cursor")
        heldState.cancelTransientInteractions()
        heldState.updateSpaceDrag(translation: -32)
        heldState.endSpaceGesture()
        expect(heldDocument.text == "word" && heldDocument.cursor == 3, "Cancellation exits active cursor mode without insertion or further movement")

        let quickDocument = FakeDocumentProxy()
        let quickState = makeState(quickDocument)
        quickState.beginSpaceGesture()
        quickState.endSpaceGesture()
        quickState.endSpaceGesture()
        expect(quickDocument.text == " ", "A normal short space press inserts exactly one space")

        let deleteDocument = FakeDocumentProxy()
        deleteDocument.setDocument(String(repeating: "x", count: 30))
        let deleteState = makeState(deleteDocument)
        deleteState.startDeleteRepeat()
        try? await Task.sleep(nanoseconds: 450_000_000)
        expect(deleteDocument.deletionCount >= 2, "Holding Delete still performs repeated deletion")
        deleteState.cancelTransientInteractions()
        let deletesAtCancel = deleteDocument.deletionCount
        try? await Task.sleep(nanoseconds: 200_000_000)
        expect(deleteDocument.deletionCount == deletesAtCancel, "Unified cancellation stops an already repeating Delete task")

        // Normal changes in the same field must not stop deletion triggered by the keyboard itself.
        let sameFieldDocument = FakeDocumentProxy()
        sameFieldDocument.setDocument(String(repeating: "x", count: 30))
        let sameFieldState = makeState(sameFieldDocument)
        sameFieldState.startDeleteRepeat()
        sameFieldDocument.setDocument(String(repeating: "y", count: 30))
        expect(!sameFieldState.cancelTransientInteractionsIfDocumentChanged(), "Same document identifier does not cancel gestures")
        sameFieldState.refreshDocumentContext()
        try? await Task.sleep(nanoseconds: 450_000_000)
        expect(sameFieldDocument.deletionCount >= 2, "Normal same-field text refresh permits repeated deletion")
        sameFieldState.cancelTransientInteractions()

        // A new field with identical exposed text must stop both timers immediately.
        let newFieldDocument = FakeDocumentProxy()
        newFieldDocument.setDocument("old text")
        let newFieldState = makeState(newFieldDocument)
        newFieldState.startDeleteRepeat()
        newFieldState.beginSpaceGesture()
        let textAtSwitch = newFieldDocument.text
        let deletesAtSwitch = newFieldDocument.deletionCount
        newFieldDocument.documentIdentifier = UUID()
        expect(newFieldState.cancelTransientInteractionsIfDocumentChanged(), "Changed document identifier cancels active gestures immediately")
        newFieldState.endSpaceGesture()
        try? await Task.sleep(nanoseconds: 400_000_000)
        newFieldState.updateSpaceDrag(translation: -32)
        expect(newFieldDocument.text == textAtSwitch && newFieldDocument.deletionCount == deletesAtSwitch, "Same text in a new field receives no deletion or stray space")
        expect(newFieldDocument.cursor == textAtSwitch.count, "New field cursor is preserved")

        let refreshedGestureDocument = FakeDocumentProxy()
        refreshedGestureDocument.setDocument("keep")
        let refreshedGestureState = makeState(refreshedGestureDocument)
        refreshedGestureState.beginSpaceGesture()
        refreshedGestureDocument.documentIdentifier = UUID()
        refreshedGestureState.refreshDocumentContext()
        refreshedGestureState.endSpaceGesture()
        expect(refreshedGestureDocument.text == "keep", "Context refresh cancels a space press after a field switch")

        // Protect against a field switch when host notifications arrive late.
        let silentSwitchDocument = FakeDocumentProxy()
        silentSwitchDocument.setDocument("keep")
        let silentSwitchState = makeState(silentSwitchDocument)
        silentSwitchState.startDeleteRepeat()
        silentSwitchDocument.setDocument("NEW FIELD")
        silentSwitchDocument.documentIdentifier = UUID()
        let deletesBeforeSilentSwitch = silentSwitchDocument.deletionCount
        try? await Task.sleep(nanoseconds: 400_000_000)
        expect(silentSwitchDocument.text == "NEW FIELD" && silentSwitchDocument.deletionCount == deletesBeforeSilentSwitch, "Repeat loop rejects a new field before any deletion without a host callback")

        let silentSpaceDocument = FakeDocumentProxy()
        silentSpaceDocument.setDocument("keep")
        let silentSpaceState = makeState(silentSpaceDocument)
        silentSpaceState.beginSpaceGesture()
        silentSpaceDocument.documentIdentifier = UUID()
        silentSpaceState.endSpaceGesture()
        expect(silentSpaceDocument.text == "keep", "Space end rejects a new field without a host callback")


        // Current Web catalog: exactly 33 styles in five families, with width and Tag kept in transformations.
        expect(KeyboardCatalog.styleGroups.count == 5, "Web's five text-style families are exposed")
        expect(KeyboardCatalog.displayStyles.count == 33 && Set(KeyboardCatalog.displayStyles).count == 33, "All 33 Web styles appear once")
        expect(!KeyboardCatalog.displayStyles.contains(.fullwidth) && !KeyboardCatalog.displayStyles.contains(.tag), "Width and Tag leave the text-style catalog")
        let groups = unchangedState.transformationGroups
        expect(groups.count == 10 && groups.flatMap(\.operations).count == 22, "Ten transformation groups and 22 operations are exposed")
        let width = groups.first { $0.title == "Fullwidth and halfwidth" }!
        expect(width.operations.count == 4, "Width group includes both widths and both Kana scripts")
        let examples: [(KeyboardTransformation, String, String)] = [
            (.halfwidthKatakana, "Ａ が ガ゛", "A が ｶ\u{3099}ﾞ"),
            (.fullwidth, "A ｶﾞ ﾞﾟ", "Ａ　ガ　゛゜"),
            (.hiragana, "ガ ｶﾞ ヴ", "が が ゔ"),
            (.katakana, "が ｶﾞ ゔ", "ガ ｶﾞ ヴ"),
            (.tag, "A中 ", "\u{E0041}中\u{E0020}")
        ]
        for (operation, input, expected) in examples {
            let result = KeyboardOperationDescriptor.transformation(operation).perform(on: input, dakutenCategories: [])
            expect(result.succeeded && result.output == expected, "Current Web behavior for \(operation.title)")
        }
        let hanDocument = FakeDocumentProxy()
        let hanState = makeState(hanDocument)
        hanDocument.setDocument("鼠标 ")
        let hanGroup = hanState.transformationGroups.first { $0.title == KeyboardTransformationCatalog.hanTitle }!
        hanState.selectOperation(hanGroup.operations[0])
        expect(Set(HanRegion.allCases) == [.cn, .tw, .hk, .jp, .kr], "The Han region pickers can use all five regions")
        expect(hanState.operationPreview?.output == "鼠標 ", "Han preview converts the exposed text with regional terms off")
        hanState.hanRegionalTerms = true
        expect(hanState.operationPreview?.output == "滑鼠 ", "Changing regional terms updates the active Han conversion")
        hanState.hanTargetRegion = .jp
        expect(!hanState.supportsHanRegionalTerms && !hanState.convertsHanRegionalTerms, "A Japanese target disables and clears the displayed regional terms setting")
        expect(hanState.activeOperation == .transformation(.han(from: .cn, to: .jp, regionalTerms: false)), "Unsupported regional terms are turned off in the active operation")
        hanState.hanTargetRegion = .cn
        expect(!hanState.supportsHanRegionalTerms && hanState.operationPreview?.output == "鼠标 ", "An identical source and target preserve the input without regional terms")
        hanState.hanTargetRegion = .tw
        expect(!hanState.hanRegionalTerms && hanState.operationPreview?.output == "鼠標 ", "Returning to a supported direction leaves regional terms off")
        hanState.hanRegionalTerms = true
        hanState.copyResult()
        expect(UIPasteboard.general.string == "滑鼠 " && hanDocument.text == "鼠标 ", "Copy Han result preserves the host text")
        hanState.applyActiveOperation()
        expect(hanState.fieldConfirmation?.output == "滑鼠 " && hanDocument.deletionCount == 0, "Han conversion waits for Field confirmation")
        hanDocument.setDocument("改动 ")
        hanState.confirmFieldReplacement()
        expect(hanDocument.text == "改动 " && hanDocument.deletionCount == 0, "Host edits invalidate a Han Field confirmation")
        hanDocument.setDocument("鼠标 ")
        hanState.applyActiveOperation()
        hanState.confirmFieldReplacement()
        expect(hanDocument.text == "滑鼠 ", "Confirmed Han conversion replaces the exposed Field")
        hanState.hanSourceRegion = .tw
        hanState.hanTargetRegion = .cn
        hanState.hanRegionalTerms = true
        let reloadedHanDocument = FakeDocumentProxy()
        let reloadedHanState = makeState(reloadedHanDocument)
        expect(reloadedHanState.hanSourceRegion == .tw && reloadedHanState.hanTargetRegion == .cn && reloadedHanState.convertsHanRegionalTerms, "Keyboard Han conversion settings survive a new state")
        expect(hanState.operationPreview?.output == "鼠标 ", "Changing both regions updates the preview in the reverse direction")
        hanDocument.setDocument("鼠标 ")
        hanState.repeatLastOperation()
        expect(hanState.fieldConfirmation?.output == "滑鼠 ", "Repeat reuses the last confirmed Han direction and regional terms")
        let previewDocument = FakeDocumentProxy()
        let previewState = makeState(previewDocument)
        previewDocument.setDocument("abc ")
        previewState.selectOperation(.transformation(.fullwidth))
        expect(previewState.operationPreview?.output == "ａｂｃ　", "Read-only result preview uses the current operation")
        expect(previewDocument.text == "abc " && previewDocument.deletionCount == 0, "Preview does not edit host text")
        expect(previewState.previewSourceText.map { previewState.stylePreview(.mathBold, source: $0) } == "𝐚𝐛𝐜 ", "Style row previews use current exposed text")
        previewState.copyResult()
        expect(UIPasteboard.general.string == "ａｂｃ　" && previewDocument.text == "abc ", "Copy Result writes the conversion without replacing the host input")
        previewState.applyActiveOperation()
        expect(previewState.fieldConfirmation != nil, "New conversions retain Field confirmation")
        previewState.confirmFieldReplacement()
        expect(previewDocument.text == "ａｂｃ　", "Confirmed new conversion replaces exposed text")
        expect(UnicodeTransformer.applyKanaCombiningMark("ｶ", mark: .dakuten, categories: [.lettersKanaHanNumbers]) == "ｶ\u{3099}", "Halfwidth Kana receives combining dakuten as on Web")

        defaults.set("subscript,sansBold,subscript", forKey: SharedKeyboardDefaults.favoriteStyles)
        previewState.reloadSharedSettings()
        expect(previewState.displayedFavoriteStyles == [.subscript, .sansBold], "Saved favorites retain insertion order and drop duplicate entries")
        previewState.toggleFavorite(.subscript)
        previewState.toggleFavorite(.subscript)
        expect(previewState.displayedFavoriteStyles == [.sansBold, .subscript], "Removing and re-adding a favorite appends it")
        expect(defaults.string(forKey: SharedKeyboardDefaults.favoriteStyles) == [TextStyle.sansBold.rawValue, TextStyle.subscript.rawValue].joined(separator: ","), "Favorite insertion order is persisted for the host")
        expect(!previewState.displayedStyleGroups.flatMap { $0 }.contains(.subscript), "Favorites leave their family card")

        let malformed = "\\u{} \\u0041 "
        let tolerantOperation = KeyboardOperationDescriptor.unicodeEscape(.decode(.common))
        let tolerant = tolerantOperation.perform(on: malformed, dakutenCategories: [])
        expect(tolerant.succeeded && tolerant.errorMessage == nil && !tolerant.warningMessages.isEmpty, "Malformed escape fragments produce warnings rather than a fatal conversion")
        expect(tolerant.output == "\\u{} A ", "Tolerant decoding preserves invalid fragments and decodes the later valid escape")
        let tolerantDocument = FakeDocumentProxy()
        let tolerantState = makeState(tolerantDocument)
        tolerantDocument.setDocument(malformed)
        tolerantState.selectOperation(tolerantOperation)
        expect(tolerantState.operationPreview?.output == "\\u{} A " && tolerantState.operationPreview?.warningMessages.isEmpty == false, "Preview retains complete tolerant output alongside warnings")
        tolerantState.copyResult()
        expect(UIPasteboard.general.string == "\\u{} A " && tolerantDocument.text == malformed, "Copy accepts a decoded result with warnings without editing the host")
        tolerantState.applyActiveOperation()
        expect(tolerantState.fieldConfirmation != nil && tolerantDocument.text == malformed && tolerantDocument.deletionCount == 0, "Warnings never bypass Field replacement confirmation")
        tolerantState.confirmFieldReplacement()
        expect(tolerantDocument.text == "\\u{} A ", "Confirmed tolerant result replaces the exposed Field")
        tolerantDocument.setDocument(malformed)
        tolerantState.applyActiveOperation()
        tolerantDocument.setDocument("DO NOT TOUCH ")
        tolerantState.confirmFieldReplacement()
        expect(tolerantDocument.text == "DO NOT TOUCH ", "A changed host field still invalidates a tolerant-decoding confirmation")
        let longSource = "HEAD" + String(repeating: "a", count: 260) + "TAIL "
        let longDocument = FakeDocumentProxy()
        let longState = makeState(longDocument)
        longDocument.setDocument(longSource)
        longState.selectOperation(.style(.reversedBackwards))
        let expectedTail = UnicodeTransformer.transform(String(longSource.suffix(240)), style: .reversedBackwards)
        expect(longState.previewSourceText.map { longState.stylePreview(.reversedBackwards, source: $0) } == expectedTail, "Backwards style previews read the last 240 UTF16 units as on Web")
        longState.copyResult()
        let complete = UnicodeTransformer.transform(longSource, style: .reversedBackwards)
        expect(UIPasteboard.general.string == complete && complete.utf16.count > 240, "Copy Result uses the entire target rather than its row preview")
        let cache = NativeStylePreviews()
        let surrogateHead = String(repeating: "a", count: 239) + "😀tail"
        expect(cache.get(surrogateHead, style: .sans) == UnicodeTransformer.transform(String(repeating: "a", count: 239), style: .sans), "Head preview never includes a split high surrogate")
        let surrogateTail = "head😀" + String(repeating: "b", count: 239)
        expect(cache.get(surrogateTail, style: .reversedBackwards) == UnicodeTransformer.transform(String(repeating: "b", count: 239), style: .reversedBackwards), "Tail preview never includes a split low surrogate")
        let composed = "é"
        let decomposed = "e\u{301}"
        _ = cache.get(composed, style: .sans)
        let decomposedPreview = cache.get(decomposed, style: .sans)
        expect(decomposedPreview.utf8.elementsEqual(UnicodeTransformer.transform(decomposed, style: .sans).utf8), "Preview cache distinguishes canonically equivalent spellings by exact bytes")
        let retainedBuffer = String(repeating: "same ", count: 1000)
        expect(cache.get(retainedBuffer, style: .sans) == cache.get(retainedBuffer, style: .sans), "Preview cache safely reuses an unchanged immutable buffer")

        let localizationBundle = Bundle(path: CommandLine.arguments[1])!
        let chineseBundle = Bundle(path: localizationBundle.path(forResource: "zh-Hans", ofType: "lproj")!)!
        expect(KeyboardText.string("Dakuten", language: "zh-Hans", bundle: localizationBundle) == "浊点", "Dynamic Chinese catalog titles load from the selected language bundle")
        expect(KeyboardText.string("Dakuten", language: "ja", bundle: localizationBundle) == "濁点", "Dynamic Japanese catalog titles load from the selected language bundle")
        expect(KeyboardText.string("Dakuten", language: "en", bundle: chineseBundle) == "Dakuten", "Explicit English never falls back to an otherwise Chinese bundle")
        expect(KeyboardText.string("Dakuten", language: "system", bundle: chineseBundle) == "浊点", "System mode respects the bundle's selected localization")
        expect(KeyboardText.string(KeyboardTransformationCatalog.hanTitle, language: "zh-Hans", bundle: localizationBundle) == "CJK汉字互转", "The Han conversion catalog title is localized in Chinese")
        expect(KeyboardText.string(HanRegion.tw.keyboardTitle, language: "ja", bundle: localizationBundle) == "台湾（繁体字）", "Han regions are localized in Japanese")
        expect(KeyboardText.string("Convert Regional Terms", language: "en", bundle: chineseBundle) == "Convert Regional Terms", "Explicit English uses the source label for Han regional terms")
        expect(KeyboardText.string("Escape Encode · %@", language: "zh-Hans", bundle: localizationBundle) == "转义编码·%@", "Dynamic escape-operation titles have localized format templates")
        let localizedDiagnostic = String(format: KeyboardText.string("Invalid Unicode escape: %@", language: "ja", bundle: localizationBundle), "\\u{}")
        expect(localizedDiagnostic == "無効なUnicodeエスケープ：\\u{}", "Localized Unicode warnings preserve the exact invalid fragment")

        for removed in [TextStyle.fullwidth, .tag] {
            defaults.set(removed.rawValue, forKey: SharedKeyboardDefaults.selectedStyle)
            defaults.set("tag,sansBold,fullwidth,subscript,sansBold", forKey: SharedKeyboardDefaults.favoriteStyles)
            let migrationDocument = FakeDocumentProxy()
            let migratedState = makeState(migrationDocument)
            expect(migratedState.selectedStyle == .sans && migratedState.activeOperation == .style(.sans), "Removed style \(removed.rawValue) migrates to Sans on initialization")
            expect(defaults.string(forKey: SharedKeyboardDefaults.selectedStyle) == TextStyle.sans.rawValue, "Initialization persists the migrated style")
            expect(migratedState.displayedFavoriteStyles == [.sansBold, .subscript] && defaults.string(forKey: SharedKeyboardDefaults.favoriteStyles) == "sansBold,subscript", "Legacy width and Tag favorites are removed and the remaining insertion order is persisted")
            defaults.set(removed.rawValue, forKey: SharedKeyboardDefaults.selectedStyle)
            defaults.set("tag,subscript,fullwidth", forKey: SharedKeyboardDefaults.favoriteStyles)
            migratedState.reloadSharedSettings()
            expect(migratedState.selectedStyle == .sans && defaults.string(forKey: SharedKeyboardDefaults.selectedStyle) == TextStyle.sans.rawValue && migratedState.displayedFavoriteStyles == [.subscript], "Reload sanitizes legacy style choices and favorites from the shared host settings")
        }
        print("State regression: \(checks) checks, \(failures) failures")
        if failures > 0 { exit(1) }
    }
}
''')

output = "Scope: deterministic state regression with fake UIKit document methods; this does not establish real iOS gesture or host-editor acceptance. Current UnicodeCore sources are compiled unchanged together with keyboard state sources in one serial temporary compiler invocation. The shipped Han conversion tables are copied beside the probe to exercise the non-SwiftPM resource lookup. Keyboard imports are adapted for the macOS probe, with Foundation imported explicitly. No Package build directory, xcodebuild, device UI, or benchmark is used.\n\n"
controller = (root / "Unicode IME Keyboard/KeyboardViewController.swift").read_text()
views = (root / "Unicode IME Keyboard/KeyboardViews.swift").read_text()
structural_checks = {
    "Controller disappearance cancels transient interactions": "override func viewWillDisappear" in controller and "keyboardState?.cancelTransientInteractions()" in controller,
    "Delete key disappearance cancels transient interactions": ".onDisappear" in views.split("private struct DeleteKey", 1)[1].split("private struct SpaceKey", 1)[0] and "state.cancelTransientInteractions()" in views.split("private struct DeleteKey", 1)[1].split("private struct SpaceKey", 1)[0],
    "Space key disappearance cancels transient interactions": ".onDisappear" in views.split("private struct SpaceKey", 1)[1].split("private struct ReturnKey", 1)[0] and "state.cancelTransientInteractions()" in views.split("private struct SpaceKey", 1)[1].split("private struct ReturnKey", 1)[0],
    "Host textWillChange checks document identity after proxy update": "proxyAdapter?.update(textDocumentProxy)\n        keyboardState?.cancelTransientInteractionsIfDocumentChanged()" in controller.split("override func textWillChange", 1)[1].split("override func textDidChange", 1)[0],
}
for name, passed in structural_checks.items():
    output += f"{'PASS' if passed else 'FAIL'}: {name} (source wiring check only)\n"

core = root / "Packages/UnicodeCore/Sources/UnicodeCore"
shutil.copytree(core / "Resources/HanConversion", build / "HanConversion")
sources = sorted(core.glob("*.swift"))
command = ["swiftc", "-j", "1", "-whole-module-optimization", "-module-cache-path", str(build / "ModuleCache"), *map(str, sources), str(build / "Mocks.swift"), *map(str, copied), str(build / "Probe.swift"), "-o", str(build / "probe")]
compile_result = subprocess.run(command, capture_output=True, text=True, timeout=120)
output += compile_result.stdout + compile_result.stderr
if compile_result.returncode == 0:
    run_result = subprocess.run([str(build / "probe"), str(localization_bundle)], capture_output=True, text=True, timeout=30)
    output += run_result.stdout + run_result.stderr
    returncode = run_result.returncode
else:
    returncode = compile_result.returncode
if not all(structural_checks.values()):
    returncode = 1
(evidence / "keyboard-state-regression-output.txt").write_text(output)
print(output)
raise SystemExit(returncode)
