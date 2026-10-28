#if DEBUG
import SwiftUI

/// Hidden acceptance fixture, enabled only in a locally signed test copy's Info.plist.
struct HostGlassProbe: View {
    @AppStorage("host.blurRadiusPx", store: SharedHostSettings.store) private var radius = 14.0
    var body: some View {
        ZStack {
            Canvas { context, size in
                for column in 0...Int(size.width / 8) {
                    let ink = column.isMultiple(of: 2) ? Color(red: 0.08, green: 0.18, blue: 0.72) : Color(red: 1, green: 0.84, blue: 0.24)
                    context.fill(Path(CGRect(x: CGFloat(column) * 8, y: 0, width: 8, height: size.height)), with: .color(ink))
                }
            }
            VStack(spacing: 24) {
                HStack {
                    Text("Backdrop acceptance").font(.headline)
                    Spacer()
                    HostSegmentedControl(values: [0.0, 14.0, 42.0], selection: $radius) { String(Int($0)) }
                        .frame(width: 260).accessibilityIdentifier("probe-radius")
                    Text("\(Int(radius))").monospacedDigit().accessibilityIdentifier("probe-radius-value")
                }
                .padding(16).hostGlassCard(blurScale: 1)
                HStack(spacing: 24) {
                    sample("Card", scale: 0.8)
                    sample("Control", scale: 0.6)
                    sample("Floating", scale: 1)
                }
                HStack(spacing: 20) {
                    Button {} label: { Image(systemName: "doc.on.doc") }
                        .buttonStyle(HostGlassButtonStyle(shape: .circle)).accessibilityLabel("Circle")
                    Button("Pill button") {}.buttonStyle(HostGlassButtonStyle(shape: .capsule))
                    Text("Foreground stays sharp").font(.title2.weight(.semibold))
                }
                .padding(16).hostGlassCard(blurScale: 1)
                Spacer(minLength: 0)
            }
            .padding(28)
        }
        .frame(minWidth: 800, idealWidth: 1000, minHeight: 520, idealHeight: 640)
        .preferredColorScheme(.light)
    }

    private func sample(_ name: String, scale: CGFloat) -> some View {
        VStack {
            Text(name).font(.headline)
            Text("Sharp foreground 123").font(.body)
            Spacer()
        }
        .padding(20)
        .frame(maxWidth: .infinity, minHeight: 220, maxHeight: 220)
        .hostGlassCard(cornerRadius: 24, blurScale: scale)
        .accessibilityIdentifier("probe-\(name)")
    }
}
#endif
