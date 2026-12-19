import SwiftUI

struct FloatingResultPane<Details: View, Actions: View>: View {
    let operation: String
    let scope: String
    private let details: Details
    private let actions: Actions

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
        ViewThatFits(in: .horizontal) {
            VStack(spacing: 0) {
                HostResultHeader(operation: operation, scope: scope, minimumTitleWidth: 200) {
                    actions.frame(width: 206)
                }
                summary
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
            }
            VStack(spacing: 0) {
                HostResultHeader(operation: operation, scope: scope) {
                    EmptyView()
                }
                VStack(spacing: 10) {
                    summary
                    actions
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
            }
        }
        .frame(maxWidth: 760, alignment: .leading)
        .hostGlassCard(cornerRadius: HostVisuals.resultCornerRadius, blurScale: 1)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .accessibilityElement(children: .contain)
    }

    private var summary: some View {
        ScrollView {
            details.frame(maxWidth: .infinity, alignment: .topLeading)
        }
        .frame(idealWidth: 200)
        .frame(height: 44)
    }
}

struct HostResultHeader<Actions: View>: View {
    let operation: String
    let scope: String
    var minimumTitleWidth: CGFloat = 0
    @ViewBuilder let actions: () -> Actions
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        HStack(spacing: 12) {
            HStack(spacing: 7) {
                Image(systemName: "terminal")
                    .foregroundStyle(HostVisuals.brandAccent)
                    .accessibilityHidden(true)
                Text(HostLocalization.string("Result"))
                    .layoutPriority(2)
                Rectangle()
                    .fill(HostVisuals.ink.opacity(0.2))
                    .frame(width: 1, height: 13)
                    .accessibilityHidden(true)
                Text(operation)
                    .minimumScaleFactor(0.85)
                Text(scope)
                    .font(.caption2)
                    .minimumScaleFactor(0.85)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 3)
                    .background(HostVisuals.ink.opacity(0.08), in: Capsule())
                    .layoutPriority(1)
            }
            .font(.caption.weight(.semibold))
            .foregroundStyle(HostVisuals.ink)
            .lineLimit(1)
            .frame(
                minWidth: minimumTitleWidth,
                idealWidth: minimumTitleWidth > 0 ? minimumTitleWidth : nil,
                maxWidth: .infinity,
                alignment: .leading
            )
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)

            actions()
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 7)
        .frame(minHeight: 38)
        .background {
            LinearGradient(
                colors: [
                    HostVisuals.brandAccent.opacity(colorScheme == .dark ? 0.24 : 0.30),
                    HostVisuals.brandAccent.opacity(colorScheme == .dark ? 0.08 : 0.09),
                ],
                startPoint: .leading,
                endPoint: .trailing
            )
            .overlay(alignment: .bottom) {
                Rectangle()
                    .fill(HostVisuals.brandAccent.opacity(colorScheme == .dark ? 0.24 : 0.22))
                    .frame(height: 1)
            }
            .clipShape(UnevenRoundedRectangle(
                topLeadingRadius: HostVisuals.resultCornerRadius,
                topTrailingRadius: HostVisuals.resultCornerRadius
            ))
            .accessibilityHidden(true)
        }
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
