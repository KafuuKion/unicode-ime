import SwiftUI

#if canImport(UIKit)
import UIKit
#endif

/// Native effects sample the view hierarchy below this shape. Tints and foreground
/// content stay in separate layers so they never soften the text or icons.
struct NativeBackdropBlur: View {
    let radius: CGFloat
    let cornerRadius: CGFloat
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast

    var body: some View {
        let amount = radius.isFinite ? min(42, max(0, radius)) : 14
        if amount > 0 && !reduceTransparency && contrast != .increased {
            #if os(macOS)
            // A CALayer nested inside a represented NSView cannot reliably see
            // sibling SwiftUI content. Material samples the app's own backdrop
            // in the same render hierarchy and exposes thickness, not a radius.
            let material = Self.material(for: amount)
            Group {
                if cornerRadius >= 999 {
                    Capsule().fill(material)
                } else {
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous).fill(material)
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
            #elseif canImport(UIKit)
            UIKitBackdrop(radius: amount, cornerRadius: cornerRadius)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
            #endif
        }
    }

    static func material(for amount: CGFloat) -> Material {
        // The saved range is 0...42, scaled to 60% for controls and 80% for cards.
        switch amount {
        case ...9: .ultraThin
        case ...17: .thin
        case ...26: .regular
        case ...35: .thick
        default: .ultraThick
        }
    }
}

#if canImport(UIKit)
private struct UIKitBackdrop: UIViewRepresentable {
    let radius: CGFloat
    let cornerRadius: CGFloat

    func makeUIView(context: Context) -> UIKitBackdropView { UIKitBackdropView() }
    func updateUIView(_ view: UIKitBackdropView, context: Context) {
        view.configure(radius: radius, cornerRadius: cornerRadius)
    }
}

private final class UIKitBackdropView: UIVisualEffectView {
    private var animator: UIViewPropertyAnimator?
    private var requestedRadius: CGFloat = 0
    private var requestedCornerRadius: CGFloat = 0

    init() {
        super.init(effect: nil)
        alpha = 1
        isOpaque = false
        isUserInteractionEnabled = false
        backgroundColor = .clear
        clipsToBounds = true
        registerForTraitChanges([UITraitUserInterfaceStyle.self, UITraitAccessibilityContrast.self]) { (view: UIKitBackdropView, _: UITraitCollection) in
            view.rebuildAnimator()
        }
    }

    required init?(coder: NSCoder) { nil }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        rebuildAnimator()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        layer.cornerRadius = min(requestedCornerRadius, max(0, min(bounds.width, bounds.height) / 2))
    }

    func configure(radius: CGFloat, cornerRadius: CGFloat) {
        requestedRadius = radius.isFinite ? min(42, max(0, radius)) : 14
        requestedCornerRadius = max(0, cornerRadius)
        layer.cornerCurve = cornerRadius >= 999 ? .circular : .continuous
        if requestedRadius == 0 {
            animator?.stopAnimation(true)
            animator = nil
            effect = nil
        } else if let animator {
            animator.fractionComplete = requestedRadius / 42
        } else if window != nil {
            rebuildAnimator()
        }
        setNeedsLayout()
    }

    private func rebuildAnimator() {
        animator?.stopAnimation(true)
        animator = nil
        effect = nil
        guard window != nil, requestedRadius > 0 else { return }
        // UIKit does not expose a public Gaussian radius. Scrub the actual clear-to-blur
        // effect, rather than fading the view; 0...42 is a continuous native effect amount.
        let animator = UIViewPropertyAnimator(duration: 1, curve: .linear) { [weak self] in
            self?.effect = UIBlurEffect(style: .systemUltraThinMaterial)
        }
        animator.pausesOnCompletion = true
        animator.startAnimation()
        animator.pauseAnimation()
        animator.fractionComplete = requestedRadius / 42
        self.animator = animator
    }
}
#endif
