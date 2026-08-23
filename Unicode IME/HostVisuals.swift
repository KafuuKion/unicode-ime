import SwiftUI

#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

enum HostVisuals {
    static let brandAccent = Color(
        red: 53.0 / 255.0,
        green: 199.0 / 255.0,
        blue: 195.0 / 255.0
    )
    static let pink = Color(
        red: 241.0 / 255.0,
        green: 120.0 / 255.0,
        blue: 171.0 / 255.0
    )

    static var semanticBackground: Color {
#if canImport(UIKit)
        Color(uiColor: .systemGroupedBackground)
#elseif canImport(AppKit)
        Color(nsColor: .windowBackgroundColor)
#else
        Color(.systemBackground)
#endif
    }

    static var opaqueCardBackground: Color {
#if canImport(UIKit)
        Color(uiColor: .secondarySystemGroupedBackground)
#elseif canImport(AppKit)
        Color(nsColor: .controlBackgroundColor)
#else
        Color(.systemBackground)
#endif
    }
}

struct HostAmbientBackground: View {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    var body: some View {
        ZStack {
            HostVisuals.semanticBackground

            if !reduceTransparency {
                LinearGradient(
                    colors: [
                        HostVisuals.brandAccent.opacity(0.16),
                        Color.clear,
                        HostVisuals.pink.opacity(0.10)
                    ],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )

                RadialGradient(
                    colors: [HostVisuals.brandAccent.opacity(0.12), .clear],
                    center: .topTrailing,
                    startRadius: 24,
                    endRadius: 520
                )
            }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

private struct HostGlassCardModifier: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    let cornerRadius: CGFloat

    @ViewBuilder
    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)

        if reduceTransparency {
            content
                .background(HostVisuals.opaqueCardBackground, in: shape)
                .overlay {
                    shape.strokeBorder(.primary.opacity(0.10), lineWidth: 1)
                }
        } else {
            content
                .glassEffect(.regular, in: shape)
        }
    }
}

extension View {
    func hostGlassCard(cornerRadius: CGFloat = 20) -> some View {
        modifier(HostGlassCardModifier(cornerRadius: cornerRadius))
    }
}

struct HostResultActionIdentifiers {
    let copy: String
    let replace: String
    let clear: String
    let showFullResult: String
}

struct HostResultActionRow: View {
    let canCopy: Bool
    let canReplace: Bool
    let canClear: Bool
    let showsFullResultAction: Bool
    let canShowFullResult: Bool
    let identifiers: HostResultActionIdentifiers
    let copy: () -> Void
    let replace: () -> Void
    let clear: () -> Void
    let showFullResult: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            actionButton(
                title: "Copy",
                help: "Copy the result to the clipboard.",
                systemImage: "doc.on.doc",
                tint: HostVisuals.brandAccent,
                isEnabled: canCopy,
                accessibilityIdentifier: identifiers.copy,
                action: copy
            )

            actionButton(
                title: "Replace Input",
                help: "Replace the targeted input with the result.",
                systemImage: "arrow.trianglehead.2.clockwise.rotate.90",
                tint: HostVisuals.brandAccent,
                isEnabled: canReplace,
                accessibilityIdentifier: identifiers.replace,
                action: replace
            )

            actionButton(
                title: "Clear",
                help: "Clear the input.",
                systemImage: "trash",
                tint: HostVisuals.pink,
                isEnabled: canClear,
                accessibilityIdentifier: identifiers.clear,
                action: clear
            )

            if showsFullResultAction {
                actionButton(
                    title: "Show Full Result",
                    help: "Show the full result.",
                    systemImage: "arrow.up.left.and.arrow.down.right",
                    tint: HostVisuals.brandAccent,
                    isEnabled: canShowFullResult,
                    accessibilityIdentifier: identifiers.showFullResult,
                    action: showFullResult
                )
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
    }

    private func actionButton(
        title: LocalizedStringKey,
        help: LocalizedStringKey,
        systemImage: String,
        tint: Color,
        isEnabled: Bool,
        accessibilityIdentifier: String,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            Label(title, systemImage: systemImage)
                .labelStyle(.iconOnly)
                .frame(maxWidth: .infinity, minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.glass)
        .tint(tint)
        .disabled(!isEnabled)
        .accessibilityLabel(Text(title))
        .accessibilityIdentifier(accessibilityIdentifier)
        .help(Text(help))
    }
}
