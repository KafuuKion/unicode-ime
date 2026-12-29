import SwiftUI

extension EnvironmentValues {
    @Entry var hostViewportSize: CGSize = .zero
    @Entry var hostEditorFocused = false
    @Entry var hostResultPresentation: Binding<Bool>?

    var hostCompactResult: Bool { hostViewportSize.width < 760 }

    var hostTypingResult: Bool {
        #if os(iOS)
        hostCompactResult && hostEditorFocused
        #else
        false
        #endif
    }
}

struct FloatingResultPane<Details: View, Actions: View>: View {
    let operation: String
    let scope: String
    private let details: Details
    private let actions: Actions
    @Environment(\.hostViewportSize) private var viewport
    @Environment(\.hostCompactResult) private var compact
    @Environment(\.hostTypingResult) private var typing
    @State private var contentHeight: CGFloat = 0
    @ScaledMetric(relativeTo: .body) private var textSize: CGFloat = 19

    init(
        operation: String,
        scope: String,
        @ViewBuilder details: () -> Details,
        @ViewBuilder actions: () -> Actions
    ) {
        self.operation = operation
        self.scope = scope
        self.details = details()
        self.actions = actions()
    }

    var body: some View {
        VStack(spacing: 0) {
            HostResultHeader(operation: operation, scope: scope) {
                if !compact { actions }
            }
            summary
            if compact {
                actions
                    .padding(.horizontal, 10)
                    .padding(.top, 2)
                    .padding(.bottom, typing ? 8 : 10)
            }
        }
        .frame(maxWidth: 760, alignment: .leading)
        .hostGlassCard(cornerRadius: HostVisuals.resultCornerRadius(for: viewport.width), blurScale: 1)
        .padding(.horizontal, compact ? 10 : 16)
        .padding(.vertical, compact ? 6 : 8)
        .accessibilityElement(children: .contain)
    }

    private var summary: some View {
        // Keep the compact header (38) and action row (50) on screen while editing.
        let minimum: CGFloat = typing ? min(48, max(40, viewport.height - 150 - 38 - 50)) : compact ? 56 : 80
        let maximum: CGFloat = typing ? 88 : compact ? 112 : 144
        return ScrollView {
            VStack(alignment: .leading, spacing: 6) { details }
                .font(.system(size: compact ? textSize * 18 / 19 : textSize))
                .lineSpacing(4)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, compact ? 18 : 20)
                .padding(.top, typing ? 8 : compact ? 12 : 13)
                .padding(.bottom, typing ? 8 : compact ? 12 : 16)
                .frame(minHeight: minimum, alignment: .leading)
        }
        .scrollBounceBehavior(.basedOnSize)
        .onScrollGeometryChange(for: CGFloat.self) { geometry in
            ceil(geometry.contentSize.height)
        } action: { _, height in
            contentHeight = height
        }
        .frame(height: min(maximum, max(minimum, contentHeight)))
    }
}

struct HostResultHeader<Actions: View>: View {
    let operation: String
    let scope: String
    var minimumTitleWidth: CGFloat = 0
    @ViewBuilder let actions: () -> Actions
    @Environment(\.hostCompactResult) private var compact
    @Environment(\.hostTypingResult) private var typing
    @ScaledMetric(relativeTo: .body) private var titleSize: CGFloat = 15

    var body: some View {
        let selected = scope == HostLocalization.string("Selection")
        HStack(spacing: 12) {
            HStack(spacing: compact ? 7 : 8) {
                HStack(spacing: compact ? 5 : 6) {
                    Image(systemName: "terminal")
                        .font(.system(size: 17, weight: .medium))
                        .frame(width: 19, height: 19)
                        .offset(y: 1)
                        .accessibilityHidden(true)
                    Text(HostLocalization.string("Result"))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                    Rectangle()
                        .fill(HostVisuals.ink.opacity(0.26))
                        .frame(width: 1, height: 16)
                        .padding(.leading, compact ? 4 : 5)
                        .padding(.trailing, compact ? 2 : 3)
                        .accessibilityHidden(true)
                }
                .foregroundStyle(HostVisuals.brandAccent.mix(with: HostVisuals.ink, by: 0.32))
                .layoutPriority(2)
                Text(operation)
                    .lineLimit(2)
                    .minimumScaleFactor(0.82)
                Text(scope)
                    .font(.system(size: titleSize * 0.8, weight: .semibold))
                    .foregroundStyle(selected ? HostVisuals.brandAccent : HostVisuals.ink.opacity(0.74))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .padding(.horizontal, 9)
                    .frame(minHeight: 22)
                    .background(selected ? HostVisuals.brandAccent.opacity(0.13) : HostVisuals.ink.opacity(0.06), in: Capsule())
                    .layoutPriority(1)
            }
            .font(.system(size: compact ? titleSize * 14 / 15 : titleSize, weight: .semibold))
            .foregroundStyle(HostVisuals.ink)
            .frame(minWidth: minimumTitleWidth, maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            actions()
        }
        .padding(.leading, compact ? 18 : 20)
        .padding(.trailing, compact ? 18 : 10)
        .padding(.vertical, typing ? 8 : compact ? 11 : 8)
        .frame(minHeight: typing ? 38 : compact ? 44 : 60)
        .background { HostCardHeaderBackground() }
    }
}

struct HostCardHeaderBackground: View {
    @Environment(\.hostViewportSize) private var viewport

    var body: some View {
        let radius = HostVisuals.resultCornerRadius(for: viewport.width)
        let accent = HostVisuals.isSnow ? HostVisuals.brandAccent : Color(red: 53 / 255, green: 199 / 255, blue: 195 / 255)
        LinearGradient(
            colors: [accent.opacity(0.27), accent.opacity(0.08)],
            startPoint: .topLeading,
            endPoint: .trailing
        )
        .overlay(alignment: .bottom) {
            Rectangle().fill(HostVisuals.brandAccent.opacity(0.2)).frame(height: 1)
        }
        .clipShape(UnevenRoundedRectangle(topLeadingRadius: radius, topTrailingRadius: radius, style: .continuous))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

struct SectionBottomMarker: View {
    var body: some View {
        Color.clear
            .frame(height: 1)
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
            .accessibilityHidden(true)
    }
}
