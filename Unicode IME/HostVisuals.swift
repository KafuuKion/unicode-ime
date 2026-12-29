import SwiftUI

#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

enum HostVisuals {
    static let resultCornerRadius: CGFloat = 24
    static func resultCornerRadius(for viewportWidth: CGFloat) -> CGFloat {
        viewportWidth < 760 ? 28 : resultCornerRadius
    }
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

enum HostGlassSurface {
    case card, floating, bead, prominent, selected
    var isButton: Bool { self == .bead || self == .prominent || self == .selected }
}

private struct HostGlassCardModifier: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.colorScheme) private var scheme
    @AppStorage("host.blurRadiusPx", store: SharedHostSettings.store) private var blurRadius = 14.0
    @AppStorage("host.appearance", store: SharedHostSettings.store) private var appearance = "snowMiku"
    let cornerRadius: CGFloat
    let blurScale: CGFloat
    let surface: HostGlassSurface

    private var snow: Bool { appearance == "snowMiku" }
    private var dark: Bool { scheme == .dark }
    private var opaque: Bool { reduceTransparency || contrast == .increased }

    func body(content: Content) -> some View {
        if cornerRadius >= 999 {
            glass(content, in: Capsule())
        } else {
            glass(content, in: RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
        }
    }

    private func glass<S: InsettableShape>(_ content: Content, in shape: S) -> some View {
        let lift = snow ? HostVisuals.color(0x31476b, 0x030a19) : HostVisuals.color(0x10302e, 0x000000)
        let radius: CGFloat = surface.isButton ? 5 : surface == .floating ? 20 : 14
        let offset: CGFloat = surface.isButton ? 3 : surface == .floating ? 12 : 8
        return content
            .background {
                if opaque {
                    shape.fill(HostVisuals.opaqueCardBackground)
                } else {
                    NativeBackdropBlur(radius: CGFloat(blurRadius) * blurScale, cornerRadius: cornerRadius)
                }
                shape.fill(fill)
                    .shadow(color: lift.opacity(dark ? 0.30 : surface == .floating ? 0.26 : 0.16), radius: radius, y: offset)
                    .shadow(color: lift.opacity(dark ? 0.24 : 0.08), radius: 2, y: 1)
                    .allowsHitTesting(false)
            }
            .overlay {
                if contrast == .increased {
                    shape.strokeBorder(HostVisuals.ink, lineWidth: 2).allowsHitTesting(false)
                } else {
                    shape.strokeBorder(rim, lineWidth: 1).allowsHitTesting(false)
                }
            }
    }

    private var rim: LinearGradient {
        let edge = snow ? HostVisuals.color(0x7d9bc2, 0x94bfdc) : Color.white
        return LinearGradient(stops: [
            .init(color: .white.opacity(dark ? 0.36 : 0.92), location: 0),
            .init(color: .white.opacity(dark ? 0.18 : 0.56), location: 0.28),
            .init(color: edge.opacity(dark ? 0.10 : 0.18), location: 0.58),
            .init(color: edge.opacity(dark ? 0.18 : snow ? 0.30 : 0.82), location: 1)
        ], startPoint: .topLeading, endPoint: .bottomTrailing)
    }

    private var fill: LinearGradient {
        let crown = snow ? HostVisuals.color(0xffffff, 0xe2f6ff) : HostVisuals.color(0xffffff, 0xe1fffc)
        let colors: [Color]
        switch surface {
        case .prominent:
            colors = snow ? [
                HostVisuals.color(0xd6faff, 0xc0f1fd).opacity(dark ? 0.74 : 0.92),
                HostVisuals.color(0xb2f3ff, 0xb2f3ff).opacity(dark ? 0.62 : 0.84),
                HostVisuals.color(0x96def0, 0x8cd6e8).opacity(dark ? 0.58 : 0.80)
            ] : [
                HostVisuals.color(0x66ded9, 0x58d6d1).opacity(dark ? 0.36 : 0.46),
                HostVisuals.color(0x35c7c3, 0x35c7c3).opacity(dark ? 0.24 : 0.34),
                HostVisuals.color(0x148f8b, 0x148f8b).opacity(dark ? 0.22 : 0.30)
            ]
        case .bead, .selected:
            let middle = surface == .selected
                ? (snow ? HostVisuals.color(0xc0f1fd, 0xc0f1fd) : HostVisuals.color(0x88e8e1, 0x35c7c3))
                : (snow ? HostVisuals.color(0xf4faff, 0xe2f6ff) : crown)
            colors = [crown.opacity(dark ? 0.17 : 0.64), middle.opacity(dark ? 0.1 : 0.36),
                      middle.opacity(dark ? 0.04 : 0.22), crown.opacity(dark ? 0.1 : 0.42)]
        case .floating:
            let tint = snow ? HostVisuals.color(0xf6fbff, 0x262e3e) : HostVisuals.color(0xfafdfd, 0x2c3a3a)
            let dock = tint.opacity(snow ? 0.58 : 0.38).mix(with: HostVisuals.semanticBackground, by: 0.22)
            colors = [dock.mix(with: crown, by: dark ? 0.08 : 0.27), dock, dock]
        case .card:
            let tint = snow ? HostVisuals.color(0xf4faff, 0x232b3b).opacity(0.46)
                            : HostVisuals.color(0xffffff, 0x2a3b3a).opacity(dark ? 0.2 : 0.26)
            colors = [tint.mix(with: crown, by: dark ? 0.06 : 0.30), tint, tint]
        }
        return LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

extension View {
    func hostGlassCard(cornerRadius: CGFloat = 24, blurScale: CGFloat = 0.8, surface: HostGlassSurface? = nil) -> some View {
        modifier(HostGlassCardModifier(cornerRadius: cornerRadius, blurScale: blurScale,
                                      surface: surface ?? (blurScale >= 1 ? .floating : .card)))
    }
}

/// One translucent card per section, shared by the feature catalogs and settings.
struct HostCatalog<Header: View, Content: View>: View {
    private let header: Header
    private let cardOpacity: Double
    private let content: Content
    private let tiesBalloonsToTitles: Bool
    @Environment(\.hostViewportSize) private var viewport
    @State private var startsLeading = Bool.random()
    init(tiesBalloonsToTitles: Bool = false, cardOpacity: Double = 1,
         @ViewBuilder header: () -> Header = { EmptyView() }, @ViewBuilder content: () -> Content) {
        self.header = header()
        self.cardOpacity = cardOpacity
        self.tiesBalloonsToTitles = tiesBalloonsToTitles
        self.content = content()
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 20) {
                header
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
                                HostCardBalloon(leading: leads, overhang: viewport.width < 760 ? 12 : 24)
                            }
                            section.footer.font(.caption).foregroundStyle(.secondary).padding(.horizontal, 8)
                        }
                        .opacity(cardOpacity)
                        .allowsHitTesting(cardOpacity == 1)
                    }
                }
                Color.clear.frame(height: 1).id("native-catalog-bottom")
            }
            .padding(.horizontal, viewport.width < 760 ? 16 : 24)
            .padding(.top, 28)
            .padding(.bottom, 20)
            .frame(maxWidth: 808)
            .frame(maxWidth: .infinity)
        }
        .scrollClipDisabled()
        .hostScrollEdge()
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

    @Environment(\.hostViewportSize) private var viewport
    @Environment(\.hostCompactResult) private var compact
    @Environment(\.hostTypingResult) private var typing
    @Environment(\.hostResultPresentation) private var presentation
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .callout) private var labelSize: CGFloat = 15

    var body: some View {
        HStack(spacing: 6) {
            actionButton(
                title: "Copy",
                help: "Copy the result to the clipboard.",
                systemImage: "doc.on.doc",
                prominent: true,
                isEnabled: canCopy,
                accessibilityIdentifier: identifiers.copy,
                action: copy
            )
            actionButton(
                title: "Replace Input",
                help: "Replace the targeted input with the result.",
                systemImage: "arrow.right.to.line",
                isEnabled: canReplace,
                accessibilityIdentifier: identifiers.replace,
                action: replace
            )
            actionButton(
                title: "Clear",
                help: "Clear the input.",
                systemImage: "trash",
                destructive: true,
                isEnabled: canClear,
                accessibilityIdentifier: identifiers.clear,
                action: clear
            )
            if let presentation {
                HostResultCloseButton { presentation.wrappedValue = false }
            } else if showsFullResultAction {
                actionButton(
                    title: "Show Full Result",
                    help: "Show the full result.",
                    systemImage: "arrow.up.right.and.arrow.down.left",
                    iconOnly: true,
                    isEnabled: canShowFullResult,
                    accessibilityIdentifier: identifiers.showFullResult,
                    action: showFullResult
                )
            }
        }
        .accessibilityElement(children: .contain)
    }

    private func actionButton(
        title: LocalizedStringKey,
        help: LocalizedStringKey,
        systemImage: String,
        prominent: Bool = false,
        destructive: Bool = false,
        iconOnly: Bool = false,
        isEnabled: Bool,
        accessibilityIdentifier: String,
        action: @escaping () -> Void
    ) -> some View {
        let showLabel = viewport.width >= 1100 && !iconOnly && !typeSize.isAccessibilitySize
        return Button(action: action) {
            HStack(spacing: 6) {
                if destructive {
                    Image(systemName: systemImage).foregroundStyle(HostVisuals.pink.opacity(isEnabled ? 1 : 0.38))
                } else {
                    Image(systemName: systemImage)
                }
                if showLabel {
                    Text(title).font(.system(size: labelSize, weight: .semibold)).lineLimit(1)
                }
            }
            .font(.system(size: 18, weight: .medium))
            .padding(.leading, showLabel ? 12 : 0)
            .padding(.trailing, showLabel ? (prominent ? 18 : 16) : 0)
            .frame(maxWidth: compact ? .infinity : nil)
        }
        .buttonStyle(HostGlassButtonStyle(
            shape: compact || showLabel ? .capsule : .circle, tint: HostVisuals.ink,
            horizontalPadding: 0, minimumHeight: typing ? 40 : 44, prominent: prominent
        ))
        .disabled(!isEnabled)
        .accessibilityLabel(Text(title))
        .accessibilityIdentifier(accessibilityIdentifier)
        .help(Text(help))
    }
}

private struct HostResultCloseButton: View {
    let close: () -> Void
    @Environment(\.hostCompactResult) private var compact

    var body: some View {
        Button(action: close) {
            Image(systemName: "xmark")
                .font(.system(size: 18, weight: .medium))
                .frame(maxWidth: compact ? .infinity : nil)
        }
        .buttonStyle(HostGlassButtonStyle(shape: compact ? .capsule : .circle, tint: HostVisuals.ink, horizontalPadding: 0))
        .keyboardShortcut(.cancelAction)
        .accessibilityLabel("Close")
        .accessibilityIdentifier("close-full-result")
        .help("Close")
    }
}

private struct HostResultOverlay<Expanded: View, Actions: View>: ViewModifier {
    @Binding var isPresented: Bool
    let namespace: Namespace.ID
    let operation: String
    let scope: String
    let expandedIdentifier: String
    let expanded: () -> Expanded
    let actions: () -> Actions
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.hostViewportSize) private var viewport
    @Environment(\.hostCompactResult) private var compact
    @ScaledMetric(relativeTo: .body) private var textSize: CGFloat = 19

    private var resultActions: some View {
        actions().environment(\.hostResultPresentation, $isPresented)
    }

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
                                if !compact { resultActions }
                            }
                            ScrollView {
                                VStack(alignment: .leading, spacing: 6) { expanded() }
                                    .font(.system(size: compact ? textSize * 18 / 19 : textSize))
                                    .lineSpacing(4)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.horizontal, compact ? 18 : 20)
                                    .padding(.vertical, compact ? 12 : 16)
                            }
                            .scrollBounceBehavior(.basedOnSize)
                            if compact {
                                resultActions
                                    .padding(.horizontal, 10)
                                    .padding(.top, 2)
                                    .padding(.bottom, 10)
                            }
                        }
                        .environment(\.hostEditorFocused, false)
                        .frame(maxWidth: 760)
                        .hostGlassCard(cornerRadius: HostVisuals.resultCornerRadius(for: viewport.width), blurScale: 1)
                        .matchedGeometryEffect(id: "result-pane", in: namespace, isSource: true)
                        .padding(.horizontal, compact ? 10 : 16)
                        .padding(.vertical, compact ? 12 : min(96, viewport.height * 0.12))
                        .accessibilityElement(children: .contain)
                        .accessibilityIdentifier(expandedIdentifier)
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
    func hostResultOverlay<Expanded: View, Actions: View>(
        isPresented: Binding<Bool>,
        namespace: Namespace.ID,
        operation: String,
        scope: String,
        expandedIdentifier: String,
        @ViewBuilder expanded: @escaping () -> Expanded,
        @ViewBuilder actions: @escaping () -> Actions
    ) -> some View {
        modifier(HostResultOverlay(
            isPresented: isPresented, namespace: namespace, operation: operation, scope: scope,
            expandedIdentifier: expandedIdentifier, expanded: expanded, actions: actions
        ))
    }
}
