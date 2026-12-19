import SwiftUI

/// App controls use a fixed circular icon target or a text capsule; system button padding is bypassed.
struct HostGlassButtonStyle: ButtonStyle {
    enum Shape: Equatable { case circle, capsule }

    let shape: Shape
    var tint: Color? = nil

    func makeBody(configuration: Configuration) -> some View {
        HostGlassButtonBody(configuration: configuration, shape: shape, tint: tint ?? HostVisuals.brandAccent)
    }
}

private struct HostGlassButtonBody: View {
    let configuration: ButtonStyleConfiguration
    let shape: HostGlassButtonStyle.Shape
    let tint: Color
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme
    @State private var isHovered = false

    var body: some View {
        label
            .foregroundStyle(tint.opacity(isEnabled ? 1 : 0.38))
            .background {
                Capsule()
                    .fill(tint.opacity(configuration.isPressed ? 0.13 : isHovered && isEnabled ? 0.055 : 0))
            }
            .hostGlassCard(cornerRadius: 999, blurScale: 0.6)
            .overlay {
                Capsule()
                    .strokeBorder(.white.opacity(configuration.isPressed ? 0.20 : colorScheme == .dark ? 0.12 : 0.28), lineWidth: 0.5)
                    .allowsHitTesting(false)
            }
            .onHover { isHovered = $0 }
            .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: configuration.isPressed)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: isHovered)
    }

    @ViewBuilder
    private var label: some View {
        switch shape {
        case .circle:
            configuration.label
                .labelStyle(.iconOnly)
                .font(.system(size: 18, weight: .medium))
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        case .capsule:
            configuration.label
                .padding(.horizontal, 16)
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(Capsule())
        }
    }
}

/// One capsule well and a moving glass capsule for the selected value.
struct HostSegmentedControl<Value: Hashable>: View {
    let values: [Value]
    @Binding var selection: Value?
    let label: (Value) -> String
    let accessibilityLabel: (Value) -> String
    @Namespace private var selectedGeometry
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.isEnabled) private var isEnabled

    init(values: [Value], selection: Binding<Value>, label: @escaping (Value) -> String) {
        self.init(
            values: values,
            selection: Binding(
                get: { selection.wrappedValue },
                set: { if let value = $0 { selection.wrappedValue = value } }
            ),
            accessibilityLabel: label,
            label: label
        )
    }

    init(
        values: [Value],
        selection: Binding<Value?>,
        accessibilityLabel: @escaping (Value) -> String,
        label: @escaping (Value) -> String
    ) {
        self.values = values
        _selection = selection
        self.label = label
        self.accessibilityLabel = accessibilityLabel
    }

    var body: some View {
        HStack(spacing: 0) {
            ForEach(values, id: \.self) { value in
                Button {
                    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.24)) {
                        selection = value
                    }
                } label: {
                    Text(label(value))
                        .font(.callout.weight(selection == value ? .semibold : .regular))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .padding(.horizontal, values.count > 2 ? 6 : 12)
                        .frame(maxWidth: .infinity, minHeight: 40)
                        .foregroundStyle((selection == value ? HostVisuals.brandAccent : HostVisuals.ink).opacity(isEnabled ? 1 : 0.38))
                        .background {
                            if selection == value {
                                Capsule()
                                    .fill(HostVisuals.brandAccent.opacity(colorScheme == .dark ? 0.15 : 0.12))
                                    .hostGlassCard(cornerRadius: 999, blurScale: 0.6)
                                    .matchedGeometryEffect(id: "selected-value", in: selectedGeometry)
                            }
                        }
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(accessibilityLabel(value))
                .accessibilityAddTraits(selection == value ? .isSelected : [])
            }
        }
        .padding(4)
        .background {
            Capsule()
                .fill(HostVisuals.ink.opacity(colorScheme == .dark ? 0.07 : 0.055))
                .overlay {
                    Capsule().strokeBorder(HostVisuals.ink.opacity(colorScheme == .dark ? 0.12 : 0.08), lineWidth: 0.5)
                }
        }
        .hostGlassCard(cornerRadius: 999, blurScale: 0.6)
        .accessibilityElement(children: .contain)
    }
}
