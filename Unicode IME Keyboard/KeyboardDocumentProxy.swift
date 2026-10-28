import UIKit
import UnicodeCore

@MainActor
final class KeyboardDocumentProxy {
    private weak var proxy: UITextDocumentProxy?

    init(proxy: UITextDocumentProxy? = nil) {
        self.proxy = proxy
    }

    func update(_ proxy: UITextDocumentProxy) {
        self.proxy = proxy
    }

    var context: DocumentContext {
        DocumentContext(
            selectedText: proxy?.selectedText,
            textBeforeCursor: proxy?.documentContextBeforeInput,
            textAfterCursor: proxy?.documentContextAfterInput
        )
    }

    var documentIdentifier: UUID? { proxy?.documentIdentifier }
    var selectedText: String? { proxy?.selectedText }
    var textBeforeCursor: String? { proxy?.documentContextBeforeInput }
    var textAfterCursor: String? { proxy?.documentContextAfterInput }
    var hasSelection: Bool { !(proxy?.selectedText ?? "").isEmpty }
    var keyboardType: UIKeyboardType { proxy?.keyboardType ?? .default }
    var returnKeyType: UIReturnKeyType { proxy?.returnKeyType ?? .default }
    var autocapitalizationType: UITextAutocapitalizationType {
        proxy?.autocapitalizationType ?? .sentences
    }

    func insert(_ text: String) {
        proxy?.insertText(text)
    }

    func deleteBackward() {
        proxy?.deleteBackward()
    }

    func adjustCursor(byCharacterOffset offset: Int) {
        guard offset != 0 else { return }
        proxy?.adjustTextPosition(byCharacterOffset: offset)
    }

    func apply(_ output: String, to target: ReplacementTarget) {
        guard let proxy else { return }

        switch target {
        case .selection:
            proxy.insertText(output)
        case .sentence(let before, let after),
             .availableField(let before, let after):
            if after > 0 {
                proxy.adjustTextPosition(byCharacterOffset: after)
            }
            for _ in 0..<(before + after) {
                proxy.deleteBackward()
            }
            proxy.insertText(output)
        }
    }

    func copyText(_ text: String) -> Bool {
        guard !text.isEmpty else { return false }
        UIPasteboard.general.string = text
        return true
    }

    func copySelection() -> Bool {
        guard let selectedText = proxy?.selectedText, !selectedText.isEmpty else { return false }
        UIPasteboard.general.string = selectedText
        return true
    }

    func cutSelection() -> Bool {
        guard copySelection() else { return false }
        proxy?.deleteBackward()
        return true
    }

    func paste() -> Bool {
        guard let text = UIPasteboard.general.string, !text.isEmpty else { return false }
        proxy?.insertText(text)
        return true
    }

    var returnLabel: String {
        switch returnKeyType {
        case .send: "Send"
        case .search: "Search"
        case .go: "Go"
        case .done: "Done"
        case .next: "Next"
        case .join: "Join"
        case .continue: "Continue"
        case .route: "Route"
        case .emergencyCall: "Emergency"
        case .google: "Google"
        case .yahoo: "Yahoo"
        default: "Return"
        }
    }

    var allowsDoubleSpacePeriod: Bool {
        switch keyboardType {
        case .URL, .emailAddress, .phonePad, .namePhonePad, .numberPad,
             .decimalPad, .asciiCapableNumberPad, .webSearch:
            false
        default:
            true
        }
    }
}
