import SwiftUI

struct FloatingResultPane<Details: View, Actions: View>: View {
    let title: String
    private let details: Details
    private let actions: Actions

    init(
        title: String,
        @ViewBuilder details: () -> Details,
        @ViewBuilder actions: () -> Actions
    ) {
        self.title = title
        self.details = details()
        self.actions = actions()
    }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 16) {
                summary.frame(minWidth: 200, maxWidth: .infinity, alignment: .leading)
                actions.frame(width: 240)
            }
            VStack(alignment: .leading, spacing: 10) {
                summary
                actions
            }
        }
        .padding(16)
        .frame(maxWidth: 760, alignment: .leading)
        .hostGlassCard(cornerRadius: 26)
        .shadow(color: .black.opacity(0.14), radius: 18, y: 7)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .accessibilityElement(children: .contain)
    }
    private var summary: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.caption.weight(.semibold)).lineLimit(1)
            ScrollView {
                details.frame(maxWidth: .infinity, alignment: .topLeading)
            }
            .frame(height: 44)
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
