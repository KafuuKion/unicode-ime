import SwiftUI

struct InputEditor: View {
    let section: FeatureSection
    @ObservedObject var draft: DraftModel
    @Binding var textSelection: TextSelection?
    var focusedEditor: FocusState<FeatureSection?>.Binding
    let importTextFile: () -> Void
    @Environment(\.hostViewportSize) private var viewportSize

    var body: some View {
        let narrow = viewportSize.width < 760
        let radius = HostVisuals.resultCornerRadius(for: viewportSize.width)
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Label("Input", systemImage: "square.and.pencil")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(HostVisuals.brandAccent)
                    .accessibilityAddTraits(.isHeader)
                Spacer()
                Button(action: importTextFile) {
                    Label("Import Text File", systemImage: "doc.badge.plus")
                }
                .accessibilityIdentifier("import-text-file")
                .help("Import Text File")
                Button(action: paste) {
                    Label("Read Clipboard", systemImage: "doc.on.clipboard")
                }
                .accessibilityIdentifier("read-clipboard")
                .help("Read Clipboard")
            }
            .buttonStyle(HostGlassButtonStyle(shape: .circle, minimumHeight: narrow ? 36 : 44))
            .padding(.leading, 18)
            .padding([.trailing, .vertical], narrow ? 4 : 8)
            .background { HostCardHeaderBackground() }

            TextEditor(
                text: Binding {
                    draft.text
                } set: { newText in
                    draft.replaceText(with: newText, actionName: HostLocalization.string("Edit Text"))
                },
                selection: $textSelection
            )
            .font(.body.monospaced())
            .scrollContentBackground(.hidden)
            .scrollEdgeEffectHidden()
            .frame(minHeight: narrow ? 80 : 104, maxHeight: 180)
            .padding(12)
            .focused(focusedEditor, equals: section)
            .accessibilityLabel("Unicode input")
            .accessibilityIdentifier("unicode-input")
        }
        .background {
            GeometryReader { proxy in
                Color.clear.preference(key: InputEditorFramePreferenceKey.self, value: [section: proxy.frame(in: .global)])
            }
        }
        .hostGlassCard(cornerRadius: radius, blurScale: 1)
    }

    private func paste() {
        guard let clipboardText = HostClipboard.readText() else { HostNotices.shared.show("No text on clipboard"); return }
        textSelection = nil
        draft.replaceText(with: clipboardText, actionName: HostLocalization.string("Read Clipboard"))
        draft.finishEditing()
        HostNotices.shared.show("Pasted")
    }
}
