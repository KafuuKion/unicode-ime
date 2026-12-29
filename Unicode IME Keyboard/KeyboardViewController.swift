import SwiftUI
import UIKit

@MainActor
final class KeyboardViewController: UIInputViewController {
    private var proxyAdapter: KeyboardDocumentProxy?
    private var keyboardState: KeyboardState?
    private var hostingController: UIHostingController<KeyboardRootView>?
    private var keyboardHeightConstraint: NSLayoutConstraint?

    override func viewDidLoad() {
        super.viewDidLoad()

        let adapter = KeyboardDocumentProxy(proxy: textDocumentProxy)
        let state = KeyboardState(proxy: adapter)
        state.showsGlobe = needsInputModeSwitchKey
        state.hasFullAccess = hasFullAccess
        state.advanceToNextInputMode = { [weak self] in
            self?.advanceToNextInputMode()
        }

        let hostingController = UIHostingController(rootView: KeyboardRootView(state: state))
        hostingController.view.backgroundColor = .clear
        addChild(hostingController)
        view.addSubview(hostingController.view)
        hostingController.view.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            hostingController.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            hostingController.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            hostingController.view.topAnchor.constraint(equalTo: view.topAnchor),
            hostingController.view.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        hostingController.didMove(toParent: self)

        let heightConstraint = view.heightAnchor.constraint(equalToConstant: preferredKeyboardHeight)
        heightConstraint.priority = .defaultHigh
        heightConstraint.isActive = true
        keyboardHeightConstraint = heightConstraint

        proxyAdapter = adapter
        keyboardState = state
        self.hostingController = hostingController
        state.refreshDocumentContext()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        proxyAdapter?.update(textDocumentProxy)
        keyboardState?.showsGlobe = needsInputModeSwitchKey
        keyboardState?.hasFullAccess = hasFullAccess
        keyboardState?.reloadSharedSettings()
        keyboardState?.refreshDocumentContext()
    }

    override func viewWillLayoutSubviews() {
        super.viewWillLayoutSubviews()
        keyboardHeightConstraint?.constant = preferredKeyboardHeight
    }

    override func viewWillDisappear(_ animated: Bool) {
        keyboardState?.cancelTransientInteractions()
        keyboardState?.closeKaomoji()
        super.viewWillDisappear(animated)
    }

    private var preferredKeyboardHeight: CGFloat {
        if UIDevice.current.userInterfaceIdiom == .pad { return 410 }
        return view.bounds.width >= 600 ? 300 : 360
    }

    override func textWillChange(_ textInput: UITextInput?) {
        proxyAdapter?.update(textDocumentProxy)
        keyboardState?.cancelTransientInteractionsIfDocumentChanged()
        keyboardState?.reloadSharedSettings()
    }

    override func selectionDidChange(_ textInput: UITextInput?) {
        proxyAdapter?.update(textDocumentProxy)
        keyboardState?.refreshDocumentContext()
    }

    override func textDidChange(_ textInput: UITextInput?) {
        proxyAdapter?.update(textDocumentProxy)
        keyboardState?.showsGlobe = needsInputModeSwitchKey
        keyboardState?.refreshDocumentContext()
    }
}
