import SwiftUI
import Combine

final class DraftModel: ObservableObject {
    @Published var text: String
    let undoManager = UndoManager()

    init(text: String) {
        self.text = text
    }

    func replaceText(with newText: String, actionName: String) {
        let previousText = text
        guard previousText != newText else { return }

        undoManager.registerUndo(withTarget: self) { target in
            target.replaceText(with: previousText, actionName: actionName)
        }
        undoManager.setActionName(actionName)
        text = newText
    }
}
