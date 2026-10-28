import SwiftUI
import Combine

@MainActor
final class HostNotices: ObservableObject {
    static let shared = HostNotices()
    @Published private(set) var message: String?
    private var dismissal: Task<Void, Never>?
    func show(_ key: String) {
        dismissal?.cancel()
        withAnimation(.easeInOut(duration: 0.18)) { message = HostLocalization.string(key) }
        dismissal = Task { @MainActor in
            try? await Task.sleep(for: .seconds(2))
            guard !Task.isCancelled else { return }
            withAnimation(.easeInOut(duration: 0.18)) { message = nil }
        }
    }
}

struct HostNoticeView: View {
    @ObservedObject private var notices = HostNotices.shared
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        if let message = notices.message {
            Text(message).font(.callout).padding(.horizontal, 18).padding(.vertical, 12)
                .hostGlassCard(cornerRadius: 24).padding(.top, 12)
                .transition(reduceMotion ? .identity : .opacity)
                .accessibilityIdentifier("status-notice")
                .allowsHitTesting(false)
        }
    }
}
