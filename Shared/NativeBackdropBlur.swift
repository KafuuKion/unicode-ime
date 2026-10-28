import SwiftUI

#if os(macOS)
import AppKit
import CoreImage
import QuartzCore
#elseif canImport(UIKit)
import UIKit
#endif

/// Samples content behind this view. Keep this view and its ancestors at opacity 1;
/// apply translucent tints in separate layers above it.
struct NativeBackdropBlur: View {
    let radius: CGFloat
    let cornerRadius: CGFloat

    var body: some View {
        #if os(macOS)
        MacBackdrop(radius: radius, cornerRadius: cornerRadius)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        #elseif canImport(UIKit)
        UIKitBackdrop(radius: radius, cornerRadius: cornerRadius)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        #else
        Color.clear
        #endif
    }
}

#if os(macOS)
private struct MacBackdrop: NSViewRepresentable {
    let radius: CGFloat
    let cornerRadius: CGFloat

    func makeNSView(context: Context) -> MacBackdropView { MacBackdropView() }
    func updateNSView(_ view: MacBackdropView, context: Context) {
        view.configure(radius: radius, cornerRadius: cornerRadius)
    }
}

private final class MacBackdropView: NSView {
    private let samplingLayer = CALayer()
    private var blurRadius: CGFloat = -1
    private var requestedCornerRadius: CGFloat = 0
    override var isOpaque: Bool { false }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        layer?.backgroundColor = NSColor.clear.cgColor
        samplingLayer.backgroundColor = NSColor.clear.cgColor
        samplingLayer.masksToBounds = true
        samplingLayer.cornerCurve = .continuous
        samplingLayer.needsDisplayOnBoundsChange = true
        attachSamplingLayer()
    }

    convenience init() { self.init(frame: .zero) }
    required init?(coder: NSCoder) { nil }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func layout() {
        super.layout()
        updateGeometry()
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        updateGeometry()
    }

    override func viewDidChangeBackingProperties() {
        super.viewDidChangeBackingProperties()
        updateGeometry()
    }

    func configure(radius: CGFloat, cornerRadius: CGFloat) {
        let radius = radius.isFinite ? min(42, max(0, radius)) : 14
        requestedCornerRadius = max(0, cornerRadius)
        attachSamplingLayer()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        if blurRadius != radius {
            blurRadius = radius
            if radius > 0, let filter = CIFilter(name: "CIGaussianBlur") {
                filter.setValue(radius, forKey: kCIInputRadiusKey)
                // Changing an attached CIFilter's inputs is undefined. Replace it instead.
                samplingLayer.backgroundFilters = [filter]
            } else {
                samplingLayer.backgroundFilters = nil
            }
        }
        CATransaction.commit()
        updateGeometry()
    }

    private func attachSamplingLayer() {
        if samplingLayer.superlayer !== layer { layer?.addSublayer(samplingLayer) }
    }

    private func updateGeometry() {
        attachSamplingLayer()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        samplingLayer.frame = CGRect(origin: .zero, size: bounds.size)
        samplingLayer.cornerRadius = min(requestedCornerRadius, max(0, min(bounds.width, bounds.height) / 2))
        samplingLayer.contentsScale = window?.backingScaleFactor ?? NSScreen.main?.backingScaleFactor ?? 1
        CATransaction.commit()
    }
}
#elseif canImport(UIKit)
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
        layer.cornerCurve = .continuous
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
