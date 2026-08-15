import SwiftUI

#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

enum HostClipboard {
    static func readText() -> String? {
#if canImport(UIKit)
        UIPasteboard.general.string
#elseif canImport(AppKit)
        NSPasteboard.general.string(forType: .string)
#else
        nil
#endif
    }

    static func writeText(_ text: String) {
#if canImport(UIKit)
        UIPasteboard.general.string = text
#elseif canImport(AppKit)
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
#endif
    }
}

@MainActor
enum LaunchClipboardRead {
    private static var hasAttemptedRead = false

    static func claim() -> Bool {
        guard !hasAttemptedRead else { return false }
        hasAttemptedRead = true
        return true
    }
}

struct HostCommandContext {
    let canCopyResult: Bool
    let copyResult: () -> Void
    let pasteAndReplaceInput: () -> Void
}

private struct HostCommandContextKey: FocusedValueKey {
    typealias Value = HostCommandContext
}

extension FocusedValues {
    var hostCommandContext: HostCommandContext? {
        get { self[HostCommandContextKey.self] }
        set { self[HostCommandContextKey.self] = newValue }
    }
}

struct HostCommands: Commands {
    @FocusedValue(\.hostCommandContext) private var context

    var body: some Commands {
        CommandGroup(replacing: .pasteboard) {
            Button("Copy Result") {
                context?.copyResult()
            }
            .keyboardShortcut("c", modifiers: .command)
            .disabled(context?.canCopyResult != true)

            Button("Paste and Replace Input") {
                context?.pasteAndReplaceInput()
            }
            .keyboardShortcut("v", modifiers: .command)
            .disabled(context == nil)
        }
    }
}
