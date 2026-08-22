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
        VStack(alignment: .leading, spacing: 12) {
            Text(title)
                .font(.headline)
                .fixedSize(horizontal: false, vertical: true)

            ScrollView {
                details
                    .frame(maxWidth: .infinity, alignment: .topLeading)
            }
            .frame(maxHeight: 180)

            Divider()

            actions
        }
        .padding(16)
        .frame(maxWidth: 760, alignment: .leading)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .shadow(color: .black.opacity(0.18), radius: 12, y: 4)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .accessibilityElement(children: .contain)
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
