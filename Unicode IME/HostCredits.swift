import SwiftUI
import UnicodeCore

struct HostCredits: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var expanded = false
    @State private var license: License?

    private enum License: String, Identifiable {
        case kaomoji = "顔文字屋 / 顔文字館 (MIT)"
        case openCC = "OpenCC 1.4.1 (Apache License 2.0)"
        case unicode = "Unicode License v3"
        var id: String { rawValue }

        var text: String? {
            self == .kaomoji ? KaomojiLibrary.notice : HanConverter.notice
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Button {
                withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.28)) { expanded.toggle() }
            } label: {
                HStack {
                    Text("Licenses & Credits").font(.headline)
                    Spacer()
                    Image(systemName: "chevron.down").rotationEffect(.degrees(expanded ? 180 : 0))
                }
                .frame(minHeight: 40)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("credits")
            if expanded {
                VStack(alignment: .leading, spacing: 16) {
                    row("Author") { Text(verbatim: "香風基音 @KafuuKion") }
                    row("Character art sample photo") { Text("© 香風基音 @KafuuKion (sample photo)") }
                    row("Text Styles") { Link("Unicode Toys", destination: URL(string: "https://qaz.wtf/u/")!) }
                    row("Kaomoji dictionaries") { licenseButton(.kaomoji) }
                    row("CJK Han Character Conversion") {
                        licenseButton(.openCC)
                        licenseButton(.unicode)
                    }
                    row("Emoji Text") {
                        Link("Paul Butler", destination: URL(string: "https://paulbutler.org/2025/smuggling-arbitrary-data-through-an-emoji/")!)
                        Link("Bad Apple (kevinlinxc)", destination: URL(string: "https://github.com/kevinlinxc/badapple-in-an-emoji")!)
                    }
                    row("Web standards") {
                        Link("WHATWG Encoding", destination: URL(string: "https://encoding.spec.whatwg.org/")!)
                        Link("WHATWG URL", destination: URL(string: "https://url.spec.whatwg.org/")!)
                    }
                    row("Theme inspiration") {
                        Link("雪ミク 2026", destination: URL(string: "https://snowmiku.com/2026/")!)
                        Text("Costume design by cold_air")
                        Text("Key visual by ぶーた")
                    }
                }
                .font(.callout)
                .padding(.bottom, 10)
                .transition(.opacity)
            }
        }
        .sheet(item: $license) { value in
            VStack {
                HStack {
                    Text(value.rawValue).font(.headline)
                    Spacer()
                    Button { license = nil } label: { Label("Close", systemImage: "xmark") }
                        .buttonStyle(HostGlassButtonStyle(shape: .circle))
                        .keyboardShortcut(.cancelAction)
                }
                ScrollView {
                    Text(verbatim: value.text ?? HostLocalization.string("License unavailable"))
                        .font(.callout)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(20)
            .frame(minWidth: 290, idealWidth: 600, minHeight: 300, idealHeight: 540)
        }
    }

    private func licenseButton(_ license: License) -> some View {
        Button(license.rawValue) { self.license = license }
            .buttonStyle(.plain)
            .foregroundStyle(HostVisuals.brandAccent)
    }

    private func row<Content: View>(_ title: LocalizedStringKey, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
            content()
        }
    }
}
