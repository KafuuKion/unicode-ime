import SwiftUI

#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

enum HostVisuals {
    static let resultCornerRadius: CGFloat = 26
    static var isSnow: Bool { SharedHostSettings.store.string(forKey: "host.appearance") != "liquidGlass" }
    static func color(_ light: UInt32, _ dark: UInt32) -> Color {
        func components(_ value: UInt32) -> (Double, Double, Double) {
            (Double((value >> 16) & 255) / 255, Double((value >> 8) & 255) / 255, Double(value & 255) / 255)
        }
        let l = components(light), d = components(dark)
        #if canImport(UIKit)
        return Color(uiColor: UIColor { traits in
            let c = traits.userInterfaceStyle == .dark ? d : l
            return UIColor(red: c.0, green: c.1, blue: c.2, alpha: 1)
        })
        #else
        return Color(nsColor: NSColor(name: nil) { appearance in
            let c = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? d : l
            return NSColor(red: c.0, green: c.1, blue: c.2, alpha: 1)
        })
        #endif
    }
    static var brandAccent: Color { isSnow ? color(0x258ca8, 0xc0f1fd) : color(0x0b7773, 0x7cf5ef) }
    static var pink: Color { isSnow ? color(0xc94f7c, 0xf4a7c3) : color(0xe12885, 0xff7eb6) }
    static var semanticBackground: Color { isSnow ? color(0xfff8f0, 0x22232e) : color(0xedf3f2, 0x141b1b) }
    static var ink: Color { isSnow ? color(0x493c48, 0xfff2e9) : color(0x142120, 0xeef5f4) }
    static var opaqueCardBackground: Color { isSnow ? color(0xf9fbff, 0x232b3b) : color(0xf8fbfb, 0x222b2b) }
}

struct HostAmbientBackground: View {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    @AppStorage("host.appearance", store: SharedHostSettings.store) private var appearance = "snowMiku"
    var body: some View {
        ZStack {
            HostVisuals.semanticBackground
            HostSnowScenery()
                .opacity(appearance == "snowMiku" && !reduceTransparency && contrast != .increased ? 1 : 0)
            HostLocalCharacter()
                .opacity(appearance == "snowMiku" && !reduceTransparency && contrast != .increased ? 1 : 0)
            if appearance == "liquidGlass" && !reduceTransparency && contrast != .increased {
                LinearGradient(colors: [HostVisuals.brandAccent.opacity(0.16), .clear, HostVisuals.pink.opacity(0.10)], startPoint: .topLeading, endPoint: .bottomTrailing)
                RadialGradient(colors: [HostVisuals.brandAccent.opacity(0.12), .clear], center: .topTrailing, startRadius: 24, endRadius: 520)
            }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

private struct HostGlassCardModifier: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.colorScheme) private var scheme
    @AppStorage("host.blurRadiusPx", store: SharedHostSettings.store) private var blurRadius = 14.0
    let cornerRadius: CGFloat
    let blurScale: CGFloat
    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        content
            .background {
                if reduceTransparency || contrast == .increased {
                    shape.fill(HostVisuals.opaqueCardBackground)
                } else {
                    NativeBackdropBlur(radius: CGFloat(min(42, max(0, blurRadius))) * blurScale, cornerRadius: cornerRadius)
                    shape.fill(HostVisuals.opaqueCardBackground.opacity(scheme == .dark ? 0.28 : 0.34))
                    shape.fill(LinearGradient(colors: [.white.opacity(scheme == .dark ? 0.08 : 0.34), .clear], startPoint: .topLeading, endPoint: .bottomTrailing))
                }
            }
            .overlay {
                shape.strokeBorder(LinearGradient(colors: [.white.opacity(scheme == .dark ? 0.35 : 0.92), HostVisuals.brandAccent.opacity(0.12), .white.opacity(0.24)], startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: contrast == .increased ? 2 : 1)
                    .shadow(color: .black.opacity(scheme == .dark ? 0.20 : 0.07), radius: 16, y: 6)
            }
    }
}

extension View {
    func hostGlassCard(cornerRadius: CGFloat = 20, blurScale: CGFloat = 0.8) -> some View {
        modifier(HostGlassCardModifier(cornerRadius: cornerRadius, blurScale: blurScale))
    }
}

/// One translucent card per section, shared by the feature catalogs and settings.
struct HostCatalog<Content: View>: View {
    private let content: Content
    private let tiesBalloonsToTitles: Bool
    @State private var startsLeading = Bool.random()
    init(tiesBalloonsToTitles: Bool = false, @ViewBuilder content: () -> Content) {
        self.tiesBalloonsToTitles = tiesBalloonsToTitles
        self.content = content()
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 20) {
                Group(sections: content) { sections in
                    ForEach(Array(sections.enumerated()), id: \.element.id) { index, section in
                        let hasTitledAnchor = tiesBalloonsToTitles && !section.header.isEmpty
                        let leads = hasTitledAnchor || index.isMultiple(of: 2) == startsLeading
                        VStack(alignment: .leading, spacing: 8) {
                            section.header.font(.subheadline.weight(.semibold)).foregroundStyle(.secondary).padding(.horizontal, 8)
                            VStack(spacing: 0) {
                                ForEach(subviews: section.content) { row in
                                    row.padding(.horizontal, 16).padding(.vertical, 8).frame(maxWidth: .infinity, alignment: .leading)
                                }
                            }
                            .hostGlassCard()
                            .overlay(alignment: leads ? .topLeading : .topTrailing) {
                                HostCardBalloon(leading: leads)
                            }
                            section.footer.font(.caption).foregroundStyle(.secondary).padding(.horizontal, 8)
                        }
                    }
                }
                Color.clear.frame(height: 1).id("native-catalog-bottom")
            }
            .padding(.horizontal, 24)
            .padding(.top, 28)
            .padding(.bottom, 20)
            .frame(maxWidth: 900)
            .frame(maxWidth: .infinity)
        }
        .scrollClipDisabled()
        .foregroundStyle(HostVisuals.ink)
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
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(HostGlassButtonStyle(shape: .circle, tint: tint))
        .disabled(!isEnabled)
        .accessibilityLabel(Text(title))
        .accessibilityIdentifier(accessibilityIdentifier)
        .help(Text(help))
    }
}

private struct HostResultOverlay<Expanded: View>: ViewModifier {
    @Binding var isPresented: Bool
    let namespace: Namespace.ID
    let operation: String
    let scope: String
    let expanded: () -> Expanded
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    func body(content: Content) -> some View {
        content
            .disabled(isPresented)
            .accessibilityHidden(isPresented)
            .overlay {
            if isPresented {
                ZStack {
                    Color.black.opacity(0.18)
                        .ignoresSafeArea()
                        .onTapGesture { isPresented = false }
                    VStack(spacing: 0) {
                        HostResultHeader(operation: operation, scope: scope) {
                            Button { isPresented = false } label: {
                                Label("Close", systemImage: "xmark").labelStyle(.iconOnly).frame(width: 44, height: 44)
                            }
                            .buttonStyle(HostGlassButtonStyle(shape: .circle))
                            .keyboardShortcut(.cancelAction)
                            .accessibilityLabel("Close")
                            .accessibilityIdentifier("close-full-result")
                        }
                        expanded()
                            .padding(.horizontal, 12)
                            .padding(.bottom, 12)
                    }
                    .frame(maxWidth: 760)
                    .hostGlassCard(cornerRadius: HostVisuals.resultCornerRadius, blurScale: 1)
                    .matchedGeometryEffect(id: "result-pane", in: namespace, isSource: true)
                    .padding(20)
                    .accessibilityAddTraits(.isModal)
                }
                .transition(.identity)
                .zIndex(10)
            }
        }
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.36), value: isPresented)
    }
}

extension View {
    func hostResultOverlay<Expanded: View>(
        isPresented: Binding<Bool>,
        namespace: Namespace.ID,
        operation: String,
        scope: String,
        @ViewBuilder expanded: @escaping () -> Expanded
    ) -> some View {
        modifier(HostResultOverlay(
            isPresented: isPresented, namespace: namespace, operation: operation, scope: scope, expanded: expanded
        ))
    }
}
