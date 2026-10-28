import SwiftUI
import UIKit

private struct KeyboardAppearanceKey: EnvironmentKey { static let defaultValue = "snowMiku" }
private struct KeyboardBlurRadiusKey: EnvironmentKey { static let defaultValue = 14.0 }
extension EnvironmentValues {
    var keyboardAppearance: String {
        get { self[KeyboardAppearanceKey.self] }
        set { self[KeyboardAppearanceKey.self] = newValue }
    }
    var keyboardBlurRadius: Double {
        get { self[KeyboardBlurRadiusKey.self] }
        set { self[KeyboardBlurRadiusKey.self] = newValue }
    }
}

enum KeyboardPalette {
    static func color(_ light: UInt32, _ dark: UInt32, dark isDark: Bool) -> Color {
        let value = isDark ? dark : light
        return Color(red: Double(value >> 16 & 255) / 255, green: Double(value >> 8 & 255) / 255, blue: Double(value & 255) / 255)
    }

    static func accent(appearance: String, dark: Bool) -> Color {
        appearance == "snowMiku" ? color(0x258CA8, 0xC0F1FD, dark: dark) : color(0x35C7C3, 0x35C7C3, dark: dark)
    }

    static func pink(appearance: String, dark: Bool) -> Color {
        appearance == "snowMiku" ? color(0xC94F7C, 0xF4A7C3, dark: dark) : color(0xF178AB, 0xF178AB, dark: dark)
    }

}

struct KeyboardAmbientBackground: View {
    @Environment(\.keyboardAppearance) private var appearance
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    // Stable throughout this extension's view lifetime, including size and theme changes.
    @State private var balloons: [CGPoint] = KeyboardBalloonLayout.make()
    @State private var shapeOffset = Int.random(in: 0..<3)
    @State private var toneOffset = Int.random(in: 0..<3)

    var body: some View {
        let dark = scheme == .dark
        ZStack {
            if appearance == "snowMiku" {
                KeyboardPalette.color(0xFFF8F0, 0x22232E, dark: dark)
                if !reduceTransparency && contrast != .increased {
                    Canvas { context, size in
                        let ice = KeyboardPalette.color(0xB9E3E4, 0x59848C, dark: dark)
                        let rose = KeyboardPalette.color(0xEFB4C5, 0xB77692, dark: dark)
                        let band = max(6, size.height * 0.055)
                        for x in stride(from: CGFloat(0), to: size.width, by: band) {
                            let fill = Int(x / band).isMultiple(of: 2) ? ice : rose
                            context.fill(Path(CGRect(x: x, y: 0, width: band, height: band)), with: .color(fill.opacity(dark ? 0.24 : 0.62)))
                            for row in 0..<2 {
                                context.fill(Path(CGRect(x: x, y: size.height - CGFloat(row + 1) * band, width: band, height: band)), with: .color((Int(x / band) + row).isMultiple(of: 2) ? fill.opacity(dark ? 0.11 : 0.24) : .clear))
                            }
                        }
                        for x in stride(from: CGFloat(7), to: size.width, by: 18) {
                            for y in stride(from: CGFloat(10), to: size.height, by: 18) {
                                context.fill(Path(ellipseIn: CGRect(x: x, y: y, width: 1.2, height: 1.2)), with: .color(rose.opacity(dark ? 0.2 : 0.3)))
                            }
                        }
                        for (index, point) in balloons.enumerated() {
                            SnowBalloon.draw(in: context, shape: index + shapeOffset, tone: index + toneOffset, center: CGPoint(x: point.x * size.width, y: point.y * size.height), width: max(24, size.height * 0.14), dark: dark)
                        }
                    }
                }
            } else {
                Color(uiColor: .systemGroupedBackground)
                if !reduceTransparency && contrast != .increased {
                    LinearGradient(colors: [KeyboardPalette.accent(appearance: appearance, dark: dark).opacity(0.14), .clear, Color(red: 241 / 255, green: 120 / 255, blue: 171 / 255).opacity(0.1)], startPoint: .topLeading, endPoint: .bottomTrailing)
                }
            }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

private struct KeyboardGlassModifier: ViewModifier {
    @Environment(\.keyboardAppearance) private var appearance
    @Environment(\.keyboardBlurRadius) private var blurRadius
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    let cornerRadius: CGFloat
    let selected: Bool
    let special: Bool

    func body(content: Content) -> some View {
        let dark = scheme == .dark
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        let opaque = reduceTransparency || contrast == .increased
        let accent = KeyboardPalette.accent(appearance: appearance, dark: dark)
        let tint = appearance == "snowMiku" ? KeyboardPalette.color(special ? 0xDEEAF3 : 0xF4FAFF, special ? 0x354257 : 0x232B3B, dark: dark) : Color(uiColor: special ? .tertiarySystemBackground : .secondarySystemBackground)
        // Native materials use a system blur kernel. The shared 0...42 setting controls its coverage continuously.
        let intensity = min(1, max(0, blurRadius) / 42)
        content
            .background {
                ZStack {
                    if !opaque && intensity > 0 {
                        shape.fill(.ultraThinMaterial).opacity(0.45 + 0.55 * intensity)
                    }
                    shape.fill(tint.opacity(opaque ? 1 : special ? 0.5 : 0.36))
                    if selected { shape.fill(accent.opacity(opaque ? 0.2 : 0.18)) }
                    if !opaque {
                        shape.fill(LinearGradient(colors: [.white.opacity(dark ? 0.13 : 0.48), .white.opacity(0.02), accent.opacity(special ? 0.08 : 0.03)], startPoint: .topLeading, endPoint: .bottomTrailing))
                    }
                }
            }
            .overlay { shape.strokeBorder(opaque ? Color.primary.opacity(0.25) : Color.white.opacity(dark ? 0.16 : 0.65), lineWidth: 0.7) }
            .clipShape(shape)
            .shadow(color: .black.opacity(dark ? 0.22 : 0.1), radius: 2, y: 1)
    }
}

extension View {
    func keyboardGlass(cornerRadius: CGFloat, selected: Bool = false, special: Bool = false) -> some View {
        modifier(KeyboardGlassModifier(cornerRadius: cornerRadius, selected: selected, special: special))
    }
}

struct KeyboardAppearanceSettings: View {
    @AppStorage(SharedKeyboardDefaults.appearance, store: SharedKeyboardDefaults.store) private var appearance = "snowMiku"
    @AppStorage(SharedKeyboardDefaults.theme, store: SharedKeyboardDefaults.store) private var theme = "system"
    @AppStorage(SharedKeyboardDefaults.blurRadius, store: SharedKeyboardDefaults.store) private var blurRadius = 14.0

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Picker("Appearance", selection: $appearance) {
                Text("Liquid Glass").tag("liquidGlass")
                Text("雪ミク").tag("snowMiku")
            }
            Picker("Theme", selection: $theme) {
                Text("System").tag("system")
                Text("Light").tag("light")
                Text("Dark").tag("dark")
            }
            .pickerStyle(.segmented)
            HStack {
                Text("Blur")
                Slider(value: $blurRadius, in: 0...42, step: 1)
                    .accessibilityLabel("Blur")
                Text("\(Int(blurRadius))").monospacedDigit().frame(minWidth: 24)
            }
        }
        .font(.caption)
        .padding(12)
        .keyboardGlass(cornerRadius: 14)
        .padding(.horizontal, 8)
    }
}

private struct KeyboardInkModifier: ViewModifier {
    @Environment(\.keyboardAppearance) private var appearance
    @Environment(\.colorScheme) private var scheme
    @Environment(\.colorSchemeContrast) private var contrast
    func body(content: Content) -> some View {
        content.foregroundStyle(appearance == "snowMiku" && contrast != .increased ? KeyboardPalette.color(0x493C48, 0xFFF2E9, dark: scheme == .dark) : Color.primary)
            .tint(KeyboardPalette.accent(appearance: appearance, dark: scheme == .dark))
            .accentColor(KeyboardPalette.accent(appearance: appearance, dark: scheme == .dark))
    }
}
extension View {
    func keyboardInk() -> some View { modifier(KeyboardInkModifier()) }
}

private enum KeyboardBalloonLayout {
    static func make() -> [CGPoint] {
        var points: [CGPoint] = []
        for _ in 0..<100 {
            let point = CGPoint(x: Double.random(in: 0.08...0.92), y: Double.random(in: 0.15...0.82))
            if points.allSatisfy({ hypot($0.x - point.x, $0.y - point.y) >= 0.22 }) { points.append(point) }
            if points.count == 5 { break }
        }
        return points
    }
}
