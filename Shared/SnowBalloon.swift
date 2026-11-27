import SwiftUI

/// The public Web artwork rendered by native Canvas. Geometry is generated, never redrawn by hand.
enum SnowBalloon {
    private struct Figure {
        let body: Path
        let bounds: CGRect
        let normalizedBody: Path
        let highlight: Path
        let knot: Path
        let curl: Path?
        let shade: Path?
    }

    private static let figures = HostSnowArtwork.balloons.map { art in
        let body = path(art.body)
        let bounds = body.boundingRect
        let normalizedBody = bounds.isEmpty ? Path() : body.applying(
            CGAffineTransform(translationX: -bounds.minX, y: -bounds.minY)
                .concatenating(CGAffineTransform(scaleX: 1 / bounds.width, y: 1 / bounds.height))
        )
        return Figure(
            body: body, bounds: bounds, normalizedBody: normalizedBody,
            highlight: path(art.highlight), knot: path(art.knot),
            curl: art.curl.map { path($0) }, shade: art.shade.map { path($0) }
        )
    }

    /// Web card backgrounds contain a 1000×1400 SVG inside a square 74pt element.
    /// The extra transparent Canvas area accommodates the element's rotation without changing its layout size.
    struct CardLayout {
        let side: CGFloat
        let drawingOutset: CGFloat
        init(side: CGFloat = 74, drawingOutset: CGFloat = 16) {
            self.side = side
            self.drawingOutset = drawingOutset
        }
        var canvasSide: CGFloat { side + 2 * drawingOutset }
        var svgScale: CGFloat { side / 1400 }
        var svgFrame: CGRect { CGRect(x: drawingOutset + side / 7, y: drawingOutset, width: side * 5 / 7, height: side) }
        var figureCenter: CGPoint { CGPoint(x: drawingOutset + side / 2, y: drawingOutset + 500 * svgScale) }
        // Keep the CSS's literal 35.714% origin; it differs from 500/1400 by 0.00021pt at 74pt.
        var rotationOrigin: CGPoint { CGPoint(x: drawingOutset + side / 2, y: drawingOutset + side * 0.35714) }
        func rotation(_ angle: Double) -> CGAffineTransform {
            let radians = angle * .pi / 180, c = CGFloat(cos(radians)), s = CGFloat(sin(radians))
            let pivot = rotationOrigin
            return CGAffineTransform(a: c, b: s, c: -s, d: c, tx: pivot.x - c * pivot.x + s * pivot.y, ty: pivot.y - s * pivot.x - c * pivot.y)
        }
        func rotatedSVGFrame(_ angle: Double) -> CGRect { svgFrame.applying(rotation(angle)) }
    }

    static func drawCard(in context: GraphicsContext, shape index: Int, tone: Int, angle: Double, layout: CardLayout = CardLayout()) {
        let index = abs(index) % figures.count
        let art = HostSnowArtwork.balloons[index]
        var layer = context
        layer.concatenate(layout.rotation(angle))
        // SVG clips to its intrinsic viewport before CSS rotates its containing element.
        layer.clip(to: Path(layout.svgFrame))
        draw(in: layer, shape: index, tone: tone, center: layout.figureCenter, width: 300 * layout.svgScale * art.scale, dark: false, copies: 3, card: true)
    }

    /// Conservative bounds including all strokes, clipped by the same SVG viewport as the Web asset.
    /// Used by geometry verification without depending on a window or screenshot scale.
    static func cardPaintBounds(for art: HostSnowArtwork.Balloon, angle: Double, layout: CardLayout = CardLayout()) -> CGRect {
        let bounds = paintBounds(for: art)
        let k = layout.svgScale * art.scale
        let front = CGAffineTransform(a: k, b: 0, c: 0, d: k, tx: layout.figureCenter.x - k * art.cx, ty: layout.figureCenter.y - k * art.cy)
        return bounds.applying(front).intersection(layout.svgFrame).applying(layout.rotation(angle))
    }

    static func paintBounds(for art: HostSnowArtwork.Balloon) -> CGRect {
        func stroke(_ source: String, width: CGFloat, cap: CGLineCap = .butt, join: CGLineJoin = .miter) -> CGRect {
            path(source).cgPath.copy(strokingWithWidth: width, lineCap: cap, lineJoin: join, miterLimit: 10).boundingBoxOfPath
        }
        let body = path(art.body).boundingRect
        var bounds = stroke(art.body, width: 3.5)
        bounds = bounds.union(stroke(art.knot, width: 1.5))
        if !art.evenodd {
            bounds = bounds.union(stroke(art.highlight, width: 4.5, cap: .round))
            bounds = bounds.union(CGRect(x: art.gleam.cx - art.gleam.rx, y: art.gleam.cy - art.gleam.ry, width: art.gleam.rx * 2, height: art.gleam.ry * 2))
            if let curl = art.curl { bounds = bounds.union(stroke(curl, width: 6, cap: .round, join: .round)) }
            if let shade = art.shade { bounds = bounds.union(stroke(shade, width: 3, cap: .round)) }
        } else {
            // All gloss in the sweet assets is clipped to the even-odd body.
            bounds = bounds.union(body)
        }
        return bounds
    }

    static func draw(in context: GraphicsContext, shape index: Int, tone: Int, center: CGPoint, width: CGFloat, dark: Bool, copies: Int = 3, card: Bool = false) {
        let index = abs(index) % figures.count
        let art = HostSnowArtwork.balloons[index], figure = figures[index]
        let box = figure.bounds
        guard !box.isEmpty else { return }
        let colors: [UInt32] = (dark || card) ? [0xbbdde3, 0xe6bbcd, 0xe3d9c6] : [0x6faebc, 0xc88fa8, 0xc4b18f]
        func rgb(_ value: UInt32) -> Color { Color(red: Double(value >> 16 & 255) / 255, green: Double(value >> 8 & 255) / 255, blue: Double(value & 255) / 255) }
        let color = rgb(colors[abs(tone) % 3])
        let line = rgb(card ? 0x90afb5 : dark ? 0xd0e1e3 : 0x5f8d96)
        var layer = context
        layer.translateBy(x: center.x, y: center.y)
        layer.scaleBy(x: width / 300, y: width / 300)
        layer.translateBy(x: -art.cx, y: -art.cy)
        func paint(_ target: inout GraphicsContext) {
            var fill = target
            fill.translateBy(x: box.minX, y: box.minY)
            fill.scaleBy(x: box.width, y: box.height)
            fill.fill(figure.normalizedBody, with: .radialGradient(Gradient(stops: [.init(color: .white.opacity(0.12), location: 0), .init(color: color.opacity(0.035), location: 0.28), .init(color: color.opacity(0.13), location: 0.73), .init(color: color.opacity(0.39), location: 1)]), center: CGPoint(x: 0.34, y: 0.25), startRadius: 0, endRadius: 0.78), style: FillStyle(eoFill: art.evenodd))
            target.stroke(figure.body, with: .linearGradient(Gradient(stops: [.init(color: .white.opacity(0.48), location: 0), .init(color: color.opacity(0.23), location: 0.45), .init(color: color.opacity(0.7), location: 1)]), startPoint: box.origin, endPoint: CGPoint(x: box.maxX, y: box.maxY)), lineWidth: 3.5)
            var gloss = target
            if art.evenodd { gloss.clip(to: figure.body, style: FillStyle(eoFill: true)) }
            if let curl = figure.curl { gloss.stroke(curl, with: .color(Color(red: 100 / 255, green: 124 / 255, blue: 128 / 255).opacity(0.06)), style: StrokeStyle(lineWidth: 6, lineCap: .round, lineJoin: .round)) }
            gloss.stroke(figure.highlight, with: .color(.white.opacity(0.42)), style: StrokeStyle(lineWidth: 4.5, lineCap: .round))
            gloss.fill(Path(ellipseIn: CGRect(x: art.gleam.cx - art.gleam.rx, y: art.gleam.cy - art.gleam.ry, width: art.gleam.rx * 2, height: art.gleam.ry * 2)), with: .color(.white.opacity(0.32)))
            if let shade = figure.shade { gloss.stroke(shade, with: .color(color.opacity(0.36)), style: StrokeStyle(lineWidth: 3, lineCap: .round)) }
            target.fill(figure.knot, with: .color(color.opacity(0.35)))
            target.stroke(figure.knot, with: .color(line.opacity(0.2)), lineWidth: 1.5)
        }
        // Scenery composites its three copies before fading; card CSS paints three independently faded SVGs.
        if card {
            layer.opacity = 0.88
            for _ in 0..<copies { layer.drawLayer { group in group.opacity = 1; paint(&group) } }
        } else {
            layer.opacity = dark ? 0.64 : 0.88
            layer.drawLayer { group in
                group.opacity = 1
                for _ in 0..<copies { paint(&group) }
            }
        }
    }

    // Canonical balloon paths use absolute M/L/C/Q/Z SVG commands.
    private static func path(_ source: String) -> Path {
        let regex = try! NSRegularExpression(pattern: "[MLCQZ]|-?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)")
        let ns = source as NSString
        let tokens = regex.matches(in: source, range: NSRange(location: 0, length: ns.length)).map { ns.substring(with: $0.range) }
        var result = Path(), i = 0, command = "M"
        func point() -> CGPoint {
            let point = CGPoint(x: Double(tokens[i])!, y: Double(tokens[i + 1])!)
            i += 2
            return point
        }
        while i < tokens.count {
            if ["M", "L", "C", "Q", "Z"].contains(tokens[i]) { command = tokens[i]; i += 1 }
            let needed = command == "C" ? 6 : command == "Q" ? 4 : command == "Z" ? 0 : 2
            guard i + needed <= tokens.count, tokens[i..<i + needed].allSatisfy({ Double($0) != nil }) else { return Path() }
            switch command {
            case "M": result.move(to: point()); command = "L"
            case "L": result.addLine(to: point())
            case "C": let c1 = point(), c2 = point(), end = point(); result.addCurve(to: end, control1: c1, control2: c2)
            case "Q": let control = point(), end = point(); result.addQuadCurve(to: end, control: control)
            case "Z": result.closeSubpath(); command = "M"
            default: return result
            }
        }
        return result
    }
}
