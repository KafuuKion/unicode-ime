import SwiftUI
import Combine
import UnicodeCore

/// Each window owns its history. Only completed edits are saved, in the host app's domain.
final class DraftModel: ObservableObject {
    static let savedKey = "host.lastInput.v1"
    static let limit = 1024
    static let example = "Unicode IME"

    @Published private(set) var text: String
    @Published var restoreSource: RestoreSource = .auto
    let undoManager = UndoManager()

    private let storage: UserDefaults?
    private var dirty = false
    private var lastStyle: [(output: String, original: String)] = []

    init(text: String, storage: UserDefaults? = nil) {
        self.text = text
        self.storage = storage
    }

    convenience init(storage: UserDefaults) {
        let saved = storage.string(forKey: Self.savedKey) ?? ""
        self.init(text: Self.fits(saved) ? saved : Self.example, storage: storage)
    }

    static func forWindow() -> DraftModel {
        if let fixture = ProcessInfo.processInfo.environment["UNICODE_IME_TEST_DRAFT"] {
            return DraftModel(text: fixture)
        }
        return SharedHostSettings.isUITesting ? DraftModel(text: example) : DraftModel(storage: .standard)
    }

    private static func fits(_ text: String) -> Bool {
        !text.isEmpty && text.utf8.count <= limit
    }

    func finishEditing() {
        guard dirty, let storage else { return }
        if Self.fits(text) {
            storage.set(text, forKey: Self.savedKey)
        } else {
            storage.removeObject(forKey: Self.savedKey)
        }
        dirty = false
    }

    func replaceText(with newText: String, actionName: String, fromClipboard: Bool = false) {
        let previousText = text
        guard !previousText.utf8.elementsEqual(newText.utf8) else { return }

        undoManager.registerUndo(withTarget: self) { target in
            target.replaceText(with: previousText, actionName: actionName)
        }
        undoManager.setActionName(actionName)
        // Automatic clipboard refreshes never become a stored draft on their own.
        dirty = !fromClipboard
        text = newText
    }

    func rememberStyle(_ output: String, original: String, replacingIn updated: String? = nil) {
        guard !output.utf8.elementsEqual(original.utf8) else { return }
        lastStyle = [(output, original)]
        if let updated, !updated.utf8.elementsEqual(output.utf8) {
            lastStyle.append((updated, text))
        }
    }

    func restored(_ value: String, preview: Bool = false) -> String {
        if restoreSource == .auto,
           let match = lastStyle.first(where: { $0.output.utf8.elementsEqual(value.utf8) }) {
            return preview ? String(match.original.prefix(240)) : match.original
        }
        let sample: String
        if preview {
            let backwards = restoreSource == .style(.invertedBackwards) || restoreSource == .style(.reversedBackwards)
            sample = backwards ? String(value.suffix(240)) : String(value.prefix(240))
        } else {
            sample = value
        }
        return TextRestorer.restore(sample, source: restoreSource)
    }
}
