from pathlib import Path
import ast
import subprocess
import tempfile

root = Path(__file__).resolve().parents[2]
evidence = root / "data/implementation-2026-10-13"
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

        print("State regression: \(checks) checks, \(failures) failures")
        if failures > 0 { exit(1) }
    }
}
''')

output = "Scope: deterministic state regression with fake UIKit document methods; this does not establish real iOS gesture or host-editor acceptance. Current UnicodeCore sources are compiled unchanged together with keyboard state sources in one serial temporary compiler invocation. Keyboard imports are adapted for the macOS probe, with Foundation imported explicitly. No Package build directory, xcodebuild, device UI, or benchmark is used.\n\n"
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

sources = sorted((root / "Packages/UnicodeCore/Sources/UnicodeCore").glob("*.swift"))
command = ["swiftc", "-j", "1", "-whole-module-optimization", "-module-cache-path", str(build / "ModuleCache"), *map(str, sources), str(build / "Mocks.swift"), *map(str, copied), str(build / "Probe.swift"), "-o", str(build / "probe")]
compile_result = subprocess.run(command, capture_output=True, text=True, timeout=120)
output += compile_result.stdout + compile_result.stderr
if compile_result.returncode == 0:
    run_result = subprocess.run([str(build / "probe")], capture_output=True, text=True, timeout=30)
    output += run_result.stdout + run_result.stderr
    returncode = run_result.returncode
else:
    returncode = compile_result.returncode
if not all(structural_checks.values()):
    returncode = 1
(evidence / "keyboard-state-regression-output.txt").write_text(output)
print(output)
raise SystemExit(returncode)
