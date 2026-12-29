import SwiftUI

/// Only the page scroll view participates. Text editors and the kaomoji grid own their edges.
extension View {
    func hostScrollEdge() -> some View {
        modifier(HostScrollEdge())
    }
}

private struct HostScrollEdge: ViewModifier {
    @Environment(\.hostViewportSize) private var size
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorSchemeContrast) private var contrast
    @AppStorage("host.blurRadiusPx", store: SharedHostSettings.store) private var blur = 14.0
    @State private var scrolling = false
    @State private var awayFromTop = false

    func body(content: Content) -> some View {
        let narrow = size.width > 0 && size.width < 760
        let visible = scrolling && awayFromTop && narrow && !reduceTransparency && contrast != .increased && blur > 0
        content
            .scrollEdgeEffectHidden(narrow, for: .top)
            .onScrollGeometryChange(for: Bool.self) {
                $0.contentOffset.y + $0.contentInsets.top > 0.5
            } action: { _, pastTop in
                awayFromTop = pastTop
            }
            .onScrollPhaseChange { _, phase in
                scrolling = phase.isScrolling
            }
            .overlay(alignment: .top) {
                if visible {
                    ZStack(alignment: .top) {
                        edge(0.18, height: 54)
                        edge(0.55, height: 28)
                    }
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                    .transition(.opacity)
                }
            }
            .animation(reduceMotion ? nil : .easeOut(duration: visible ? 0.095 : 0.15), value: visible)
    }

    private func edge(_ factor: Double, height: CGFloat) -> some View {
        NativeBackdropBlur(radius: blur * factor, cornerRadius: 0)
            .frame(height: height)
            .mask(LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom))
    }
}
