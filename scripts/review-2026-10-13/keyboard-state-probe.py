from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parents[2]
evidence = root / "data/review-2026-10-13"
evidence.mkdir(parents=True, exist_ok=True)
build = Path(tempfile.mkdtemp(prefix="unicode-keyboard-review-"))
sources = list((root / "Packages/UnicodeCore/Sources/UnicodeCore").glob("*.swift"))
module_command = ["swiftc", "-module-cache-path", str(build / "ModuleCache"), "-emit-library", "-emit-module", "-module-name", "UnicodeCore", *map(str, sources), "-o", str(build / "libUnicodeCore.dylib"), "-emit-module-path", str(build / "UnicodeCore.swiftmodule")]
module = subprocess.run(module_command, capture_output=True, text=True)
if module.returncode:
    (evidence / "keyboard-probe-output.txt").write_text(module.stdout + module.stderr)
    raise SystemExit(module.returncode)

mocks = r'''
import Foundation
import Combine
import UnicodeCore

enum UIKeyboardType { case `default`, URL, emailAddress, phonePad, namePhonePad, numberPad, decimalPad, asciiCapableNumberPad, webSearch }
enum UIReturnKeyType { case `default`, send, search, go, done, next, join, `continue`, route, emergencyCall, google, yahoo }
enum UITextAutocapitalizationType { case none, allCharacters, words, sentences }
enum UIUserInterfaceIdiom { case phone, pad }
@MainActor protocol UITextDocumentProxy: AnyObject {
    var selectedText: String? { get }
    var documentContextBeforeInput: String? { get }
    var documentContextAfterInput: String? { get }
    var keyboardType: UIKeyboardType { get }
    var returnKeyType: UIReturnKeyType { get }
    var autocapitalizationType: UITextAutocapitalizationType { get }
    func insertText(_ text: String)
    func deleteBackward()
    func adjustTextPosition(byCharacterOffset offset: Int)
}
@MainActor final class UIPasteboard {
    static let general = UIPasteboard()
    var string: String?
}
@MainActor final class FakeDocumentProxy: UITextDocumentProxy {
    var text = ""
    var cursor = 0
    var deletionCount = 0
    var selectedText: String? = nil
    var keyboardType: UIKeyboardType = .default
    var returnKeyType: UIReturnKeyType = .default
    var autocapitalizationType: UITextAutocapitalizationType = .sentences
    var documentContextBeforeInput: String? { String(text.prefix(cursor)) }
    var documentContextAfterInput: String? { String(text.dropFirst(cursor)) }
    func setDocument(_ newText: String) { text = newText; cursor = newText.count }
    func insertText(_ output: String) {
        text = String(text.prefix(cursor)) + output + String(text.dropFirst(cursor))
        cursor += output.count
    }
    func deleteBackward() {
        deletionCount += 1
        guard cursor > 0 else { return }
        text = String(text.prefix(cursor - 1)) + String(text.dropFirst(cursor))
        cursor -= 1
    }
    func adjustTextPosition(byCharacterOffset offset: Int) {
        cursor = min(text.count, max(0, cursor + offset))
    }
}
'''
copied = []
for name in ["KeyboardModels.swift", "KeyboardOperations.swift", "KeyboardDocumentProxy.swift", "KeyboardState.swift"]:
    original = root / "Unicode IME Keyboard" / name
    copy = build / name
    copy.write_text(original.read_text().replace("import UIKit\n", "").replace("import SwiftUI\n", ""))
    copied.append(copy)
(build / "Mocks.swift").write_text(mocks)
(build / "Probe.swift").write_text(r'''
import Foundation
import UnicodeCore

@main struct Probe {
    @MainActor static func main() async {
        let suite = "keyboard-review-" + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let document = FakeDocumentProxy()
        let adapter = KeyboardDocumentProxy(proxy: document)
        let state = KeyboardState(proxy: adapter, defaults: defaults)

        document.setDocument("")
        state.refreshDocumentContext()
        print("Shift initial: \(state.shiftState)")
        state.toggleShift()
        state.toggleShift()
        print("Shift after two immediate taps: \(state.shiftState)")
        print("Shift double-tap entered caps lock: \(state.shiftState == .capsLocked)")

        document.setDocument("old ")
        state.selectOperation(.style(.sansBold))
        state.applyActiveOperation()
        print("Field confirmation created: \(state.fieldConfirmation != nil)")
        print("Confirmed source: \(state.fieldConfirmation?.plan.sourceText ?? "NONE")")
        document.setDocument("DO NOT TOUCH ")
        let replacementStart = document.text
        state.confirmFieldReplacement()
        print("Document before stale confirmation: \(replacementStart)")
        print("Document after stale confirmation: \(document.text)")
        print("Stale confirmation preserved current document: \(replacementStart == document.text)")

        document.setDocument(String(repeating: "x", count: 100))
        var repeatState: KeyboardState? = KeyboardState(proxy: adapter, defaults: defaults)
        weak var weakRepeatState = repeatState
        repeatState!.startDeleteRepeat()
        try? await Task.sleep(nanoseconds: 450_000_000)
        let deletesAtRelease = document.deletionCount
        repeatState = nil
        try? await Task.sleep(nanoseconds: 250_000_000)
        print("Repeating state survived dropping external reference: \(weakRepeatState != nil)")
        print("Deletes after dropping external reference: \(document.deletionCount - deletesAtRelease)")
        weakRepeatState?.stopDeleteRepeat()
        try? await Task.sleep(nanoseconds: 10_000_000)
        print("Repeating state released after explicit stop: \(weakRepeatState == nil)")

        let heldState = KeyboardState(proxy: adapter, defaults: defaults)
        document.setDocument(String(repeating: "x", count: 100))
        heldState.startDeleteRepeat()
        try? await Task.sleep(nanoseconds: 450_000_000)
        let deletesBeforeInvisible = document.deletionCount
        // A hidden view/controller can still retain its state. No disappearance or cancellation hook calls stopDeleteRepeat.
        try? await Task.sleep(nanoseconds: 250_000_000)
        print("Deletes with retained state and omitted gesture onEnded: \(document.deletionCount - deletesBeforeInvisible)")
        heldState.stopDeleteRepeat()

        for sentenceCount in [500, 1000, 2000, 4000] {
            let before = String(repeating: "One simple sentence. ", count: sentenceCount) + "Final"
            let context = DocumentContext(textBeforeCursor: before, textAfterCursor: " sentence.")
            let start = ContinuousClock.now
            for _ in 0..<3 { _ = ReplacementTargetPlanner.plan(for: context) }
            let elapsed = start.duration(to: .now)
            print("Planner 3 calls, sentences=\(sentenceCount), Characters=\(before.count + 10), elapsed=\(elapsed)")
        }
    }
}
''')
command = ["swiftc", "-module-cache-path", str(build / "ModuleCache"), "-I", str(build), "-L", str(build), "-lUnicodeCore", "-Xlinker", "-rpath", "-Xlinker", str(build), str(build / "Mocks.swift"), *map(str, copied), str(build / "Probe.swift"), "-o", str(build / "probe")]
compile_result = subprocess.run(command, capture_output=True, text=True)
output = "UIKit methods use a fake ASCII document model. Actual KeyboardState, KeyboardDocumentProxy, KeyboardModels and KeyboardOperations are copied with only UIKit/SwiftUI imports removed. UnicodeCore is compiled directly from current sources in a private temporary directory. This is state-machine verification, not iOS device acceptance.\n\n" + compile_result.stdout + compile_result.stderr
if compile_result.returncode == 0:
    run_result = subprocess.run([str(build / "probe")], capture_output=True, text=True)
    output += run_result.stdout + run_result.stderr
    returncode = run_result.returncode
else:
    returncode = compile_result.returncode
(evidence / "keyboard-probe-output.txt").write_text(output)
print(output)
raise SystemExit(returncode)
