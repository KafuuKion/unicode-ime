import SwiftUI

struct HostSnowScenery: View {
    @Environment(\.colorScheme) private var scheme
    private struct Sprite {
        let x = CGFloat.random(in: -1350...3750)
        let y = CGFloat.random(in: HostLocalArtwork.character == nil ? 240...1800 : -1080...1800)
        let shape = Int.random(in: 0..<HostSnowArtwork.balloons.count)
        let tone = Int.random(in: 0..<3)
        let size = CGFloat.random(in: 0.85...1.12)
        let angle = Double.random(in: -16...16)
    }
    private static func scatter() -> [Sprite] {
        var result: [Sprite] = []
        for _ in 0..<660 {
            let candidate = Sprite()
            if candidate.y < 240 && candidate.x < 2500 { continue }
            guard !HostLocalArtwork.covers(x: candidate.x, y: candidate.y, radius: 75 * candidate.size * 0.85), result.allSatisfy({ hypot($0.x - candidate.x, $0.y - candidate.y) >= 228 }) else { continue }
            result.append(candidate)
            if result.count == 22 { break }
        }
        return result
    }
    private struct Ornament {
        let x = CGFloat.random(in: -1370...3810)
        let y = CGFloat.random(in: 190...1870)
        let kind = Int.random(in: 0..<6)
        let scale: CGFloat
        let angle: Double
        let goldenNote: Bool

        init() {
            scale = kind == 3 ? .random(in: 0.55...0.8) : .random(in: 0.7...1.3)
            angle = kind == 3 ? -13 : .random(in: -25...25)
            goldenNote = kind == 3 && Bool.random()
        }
    }
    // The single closed NOTES outline from Web/src/designs/snowMiku/art.ts.
    private static let notes = Path { path in
        path.move(to: CGPoint(x: 6, y: -21))
        path.addQuadCurve(to: CGPoint(x: 9, y: -24.75), control: CGPoint(x: 6, y: -24))
        path.addLine(to: CGPoint(x: 38, y: -32))
        path.addQuadCurve(to: CGPoint(x: 43, y: -28), control: CGPoint(x: 43, y: -33.25))
        path.addLine(to: CGPoint(x: 43, y: 12))
        path.addCurve(to: CGPoint(x: 29, y: 22), control1: CGPoint(x: 43, y: 18), control2: CGPoint(x: 36, y: 22))
        path.addCurve(to: CGPoint(x: 19, y: 15), control1: CGPoint(x: 23, y: 22), control2: CGPoint(x: 19, y: 19))
        path.addCurve(to: CGPoint(x: 33, y: 5), control1: CGPoint(x: 19, y: 9), control2: CGPoint(x: 26, y: 5))
        path.addQuadCurve(to: CGPoint(x: 36, y: 5.4), control: CGPoint(x: 34.6, y: 5))
        path.addLine(to: CGPoint(x: 36, y: -18))
        path.addLine(to: CGPoint(x: 13, y: -12.25))
        path.addLine(to: CGPoint(x: 13, y: 20))
        path.addCurve(to: CGPoint(x: -1, y: 30), control1: CGPoint(x: 13, y: 26), control2: CGPoint(x: 6, y: 30))
        path.addCurve(to: CGPoint(x: -11, y: 23), control1: CGPoint(x: -7, y: 30), control2: CGPoint(x: -11, y: 27))
        path.addCurve(to: CGPoint(x: 3, y: 13), control1: CGPoint(x: -11, y: 17), control2: CGPoint(x: -4, y: 13))
        path.addQuadCurve(to: CGPoint(x: 6, y: 13.4), control: CGPoint(x: 4.6, y: 13))
        path.closeSubpath()
    }

    @State private var ornaments = (0..<70).map { _ in Ornament() }.filter { !HostLocalArtwork.covers(x: $0.x, y: $0.y, radius: $0.kind == 3 ? 56 * $0.scale * 1.2 : 40) }.prefix(45).map { $0 }
    @State private var sprites = Self.scatter()
    var body: some View {
        Canvas { context, size in
            let dark = scheme == .dark
            let rose = HostVisuals.color(0xefb4c5, 0xb77692)
            let ice = HostVisuals.color(0xb9e3e4, 0x59848c)
            let cream = HostVisuals.color(0xfffdf5, 0x443949)
            let u = max(size.width / 3840, size.height / 2160)
            for x in stride(from: CGFloat(20) * u, to: size.width, by: 78 * u) {
                for y in stride(from: CGFloat(20) * u, to: size.height, by: 78 * u) {
                    context.fill(Path(ellipseIn: CGRect(x: x, y: y, width: 3.8 * u, height: 3.8 * u)), with: .color(rose.opacity(0.18)))
                }
            }
            let tab = 76.8 * u, bottom = size.height - 192 * u, cell = 38.4 * u
            for i in 0...Int(ceil(size.width / tab)) {
                let rect = CGRect(x: CGFloat(i) * tab, y: -tab / 2, width: tab, height: 99.6 * u + tab / 2)
                context.fill(Path(roundedRect: rect, cornerRadius: tab / 2), with: .color((i.isMultiple(of: 2) ? cream : ice).opacity(dark ? 0.24 : 0.62)))
            }
            var seam = Path(); seam.move(to: CGPoint(x: 0, y: 110.4 * u)); seam.addLine(to: CGPoint(x: size.width, y: 110.4 * u))
            context.stroke(seam, with: .color(rose.opacity(0.3)), style: StrokeStyle(lineWidth: 2 * u, dash: [6 * u, 10.8 * u]))
            for col in 0...Int(ceil(size.width / cell)) {
                for row in 0..<5 {
                    let alpha = (col.isMultiple(of: 2) ? 1.0 : 0) + (row.isMultiple(of: 2) ? 1.0 : 0)
                    context.fill(Path(CGRect(x: CGFloat(col) * cell, y: bottom + CGFloat(row) * cell, width: cell, height: cell)), with: .color(rose.opacity(alpha * (dark ? 0.11 : 0.24))))
                }
            }
            let local = HostLocalArtwork.character != nil
            let scale = local ? min(size.height, size.width * 2160 / 1419) / 2160 : max(size.height / 2160, size.width / 5240)
            if local {
                var stage = context
                stage.translateBy(x: size.width - 3840 * scale, y: size.height - 2160 * scale)
                stage.scaleBy(x: scale, y: scale)
                let fit = min(1, size.width * 2160 / 1419 / max(1, size.height))
                let compact = dark ? 0.32 : 0.4
                stage.opacity = min(1, max(compact, 1 - (1 - fit) * (1 - compact) / 0.3))
                let frame = CGRect(x: 2565.6, y: 208.8, width: 1062, height: 1720.8)
                stage.fill(Path(roundedRect: frame, cornerRadius: 530.4), with: .color(cream.opacity(dark ? 0.28 : 0.58)))
                stage.stroke(Path(roundedRect: frame, cornerRadius: 530.4), with: .color(rose.opacity(0.3)), lineWidth: 3.6)
                let inner = CGRect(x: 2592, y: 235.2, width: 1009.2, height: 1668)
                stage.stroke(Path(roundedRect: inner, cornerRadius: 504), with: .color(HostVisuals.color(0xdfbd87, 0xc5a477).opacity(0.55)), style: StrokeStyle(lineWidth: 2.4, dash: [3.6, 13.2]))
                stage.fill(Path(ellipseIn: CGRect(x: 2700, y: 1851.6, width: 888, height: 96)), with: .color(rose.opacity(dark ? 0.08 : 0.14)))
            }
            for ornament in ornaments {
                var layer = context
                layer.translateBy(x: size.width + (ornament.x - 3840) * scale, y: size.height + (ornament.y - 2160) * scale)
                layer.scaleBy(x: scale * ornament.scale * 1.2, y: scale * ornament.scale * 1.2)
                layer.rotate(by: .degrees(ornament.angle))
                let ink = ornament.kind.isMultiple(of: 2) ? rose : ice
                var path = Path()
                switch ornament.kind {
                case 0:
                    for rotation in [0.0, 60, 120] {
                        var flake = Path()
                        flake.move(to: CGPoint(x: 0, y: -27)); flake.addLine(to: CGPoint(x: 0, y: 27))
                        for y in [-18.0, 18.0] {
                            flake.move(to: CGPoint(x: -8, y: y)); flake.addLine(to: CGPoint(x: 0, y: y < 0 ? -10 : 10)); flake.addLine(to: CGPoint(x: 8, y: y))
                        }
                        layer.stroke(flake.applying(CGAffineTransform(rotationAngle: rotation * .pi / 180)), with: .color(ink.opacity(0.35)), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                    }
                case 1:
                    path.move(to: CGPoint(x: 0, y: -18)); path.addQuadCurve(to: CGPoint(x: 18, y: 0), control: .zero); path.addQuadCurve(to: CGPoint(x: 0, y: 18), control: .zero); path.addQuadCurve(to: CGPoint(x: -18, y: 0), control: .zero); path.addQuadCurve(to: CGPoint(x: 0, y: -18), control: .zero); path.closeSubpath()
                    layer.fill(path, with: .color(ink.opacity(0.42)))
                case 2:
                    path.move(to: CGPoint(x: 0, y: 8)); path.addCurve(to: CGPoint(x: -5, y: -18), control1: CGPoint(x: -23, y: -8), control2: CGPoint(x: -16, y: -22)); path.addQuadCurve(to: CGPoint(x: 0, y: -14), control: CGPoint(x: -1, y: -17)); path.addQuadCurve(to: CGPoint(x: 5, y: -18), control: CGPoint(x: 1, y: -17)); path.addCurve(to: CGPoint(x: 0, y: 8), control1: CGPoint(x: 16, y: -22), control2: CGPoint(x: 23, y: -8)); path.closeSubpath()
                    layer.fill(path, with: .color(rose.opacity(0.36)))
                case 3:
                    let noteInk = ornament.goldenNote ? HostVisuals.color(0xdfbd87, 0xc5a477) : ice
                    layer.fill(Self.notes, with: .color(noteInk))
                case 4:
                    layer.fill(Path(CGRect(x: -3, y: -13, width: 6, height: 26)), with: .color(ink.opacity(0.35)))
                default:
                    layer.fill(Path(ellipseIn: CGRect(x: -5, y: -5, width: 10, height: 10)), with: .color(ice.opacity(0.4)))
                }
            }
            for sprite in sprites {
                var balloon = context
                balloon.translateBy(x: size.width + (sprite.x - 3840) * scale, y: size.height + (sprite.y - 2160) * scale)
                balloon.rotate(by: .degrees(sprite.angle))
                SnowBalloon.draw(in: balloon, shape: sprite.shape, tone: sprite.tone, center: .zero, width: 150 * scale * sprite.size, dark: dark)
            }
        }
        .clipped()
    }
}

struct HostCardBalloon: View {
    let leading: Bool
    var overhang: CGFloat = 24
    @AppStorage("host.appearance", store: SharedHostSettings.store) private var appearance = "snowMiku"
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    @State private var shape = Int.random(in: 0..<HostSnowArtwork.balloons.count)
    @State private var tone = Int.random(in: 0..<3)
    @State private var angle = Double.random(in: -20...20)
    var body: some View {
        if appearance == "snowMiku" && !reduceTransparency && contrast != .increased {
            let layout = SnowBalloon.CardLayout()
            Canvas { context, _ in
                SnowBalloon.drawCard(in: context, shape: shape, tone: tone, angle: angle, layout: layout)
            }
            .frame(width: layout.canvasSide, height: layout.canvasSide)
            .frame(width: layout.side, height: layout.side)
            .offset(x: leading ? -overhang : overhang, y: -24)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }
}
