import Foundation

nonisolated struct ArtRGB: Equatable, Sendable {
    let r: UInt8
    let g: UInt8
    let b: UInt8

    static let black = Self(r: 0, g: 0, b: 0)
    static let white = Self(r: 255, g: 255, b: 255)
}

nonisolated extension ArtEngine {
    // Match the Web tone table and its Float32 rounding between the two passes.
    private static let levels = 2048

    private static func unit(_ value: Double) -> Double { min(1, max(0, value)) }

    private static func luminance(_ red: Double, _ green: Double, _ blue: Double) -> Double {
        0.2126 * red + 0.7152 * green + 0.0722 * blue
    }

    static func densityLookup(_ coverage: [Double]) -> [Int]? {
        var ordered: [Int] = []
        for i in coverage.indices.sorted(by: { coverage[$0] < coverage[$1] }) {
            if let last = ordered.last, coverage[last] == coverage[i] { continue }
            ordered.append(i)
        }
        guard ordered.count > 1 else { return nil }
        let light = coverage[ordered[0]], dark = coverage[ordered[ordered.count - 1]]
        var best = 0
        return (0...levels).map { level in
            let target = light + (dark - light) * Double(level) / Double(levels)
            while best + 1 < ordered.count, coverage[ordered[best + 1]] <= target { best += 1 }
            let current = ordered[best]
            if best + 1 < ordered.count {
                let next = ordered[best + 1]
                if coverage[next] - target < target - coverage[current] { return next }
            }
            return current
        }
    }

    private static func toneCurve(_ settings: ArtSettings) -> [Float] {
        let exposure = exp2(settings.exposure)
        let gamma = 1 / settings.gamma
        let contrast = exp2(settings.contrast / 50)
        let shadows = 2 * settings.shadows / 100
        let highlights = 2 * settings.highlights / 100
        return (0...levels).map { level in
            let exposed = pow(unit(Double(level) / Double(levels) * exposure), gamma)
            let value = unit(0.5 + (exposed - 0.5) * contrast)
            let inverse = 1 - value
            let adjustment = shadows * (inverse * inverse) + highlights * (value * value)
            return Float(unit(value + value * inverse * adjustment))
        }
    }

    private static func sobel(_ tones: [Float], columns: Int, rows: Int, x: Int, y: Int) -> Double {
        let north = max(0, y - 1) * columns
        let center = y * columns
        let south = min(rows - 1, y + 1) * columns
        let west = max(0, x - 1)
        let east = min(columns - 1, x + 1)
        let topLeft = Double(tones[north + west]), topRight = Double(tones[north + east])
        let bottomLeft = Double(tones[south + west]), bottomRight = Double(tones[south + east])
        let dx = Double(tones[center + east]) - Double(tones[center + west])
        let dy = Double(tones[south + x]) - Double(tones[north + x])
        let horizontal = topRight - topLeft + 2 * dx + bottomRight - bottomLeft
        let vertical = bottomLeft - topLeft + 2 * dy + bottomRight - topRight
        return unit(hypot(horizontal, vertical) / 4)
    }

    private static func colorInk(_ red: Double, _ green: Double, _ blue: Double, light: Bool) -> (ArtRGB, Float) {
        let r = light ? 1 - red : red
        let g = light ? 1 - green : green
        let b = light ? 1 - blue : blue
        let peak = max(r, g, b)
        guard peak > 0 else { return (light ? .black : .white, 1) }
        let intensity = luminance(r, g, b) / peak
        // Preserve hue, lifting faint colors just enough to be legible on the selected paper.
        let minimum = 0.4
        let lift = intensity < minimum ? (minimum - intensity) / (1 - intensity) : 0
        let scale = (1 - lift) / peak
        func channel(_ component: Double) -> UInt8 {
            let ink = lift + component * scale
            return UInt8((255 * unit(light ? 1 - ink : ink)).rounded())
        }
        return (ArtRGB(r: channel(r), g: channel(g), b: channel(b)), Float(max(minimum, intensity)))
    }

    static func mapPixels(_ pixels: [UInt8], columns: Int, rows: Int, settings: ArtSettings,
                          lookup: [Int]) throws -> (indices: [Int], colors: [ArtRGB]?) {
        let light = settings.background == .light
        let reverse = light != settings.invert
        let count = columns * rows
        let curve = toneCurve(settings)
        var tones = [Float](repeating: 0, count: count)
        var colors: [ArtRGB] = []
        var intensities: [Float] = []
        if settings.color {
            colors.reserveCapacity(count)
            intensities.reserveCapacity(count)
        }
        for row in 0..<rows {
            try Task.checkCancellation()
            for i in row * columns..<(row + 1) * columns {
                let red = Double(pixels[4 * i]) / 255
                let green = Double(pixels[4 * i + 1]) / 255
                let blue = Double(pixels[4 * i + 2]) / 255
                let alpha = Double(pixels[4 * i + 3]) / 255
                let level = Int((luminance(red, green, blue) * Double(levels)).rounded())
                let value = Double(curve[level])
                tones[i] = Float((reverse ? 1 - value : value) * alpha)
                if settings.color {
                    let (color, intensity) = colorInk(red, green, blue, light: light)
                    colors.append(color)
                    intensities.append(intensity)
                }
            }
        }

        let strength = settings.edges / 100
        var indices: [Int] = []
        indices.reserveCapacity(count)
        for y in 0..<rows {
            try Task.checkCancellation()
            for x in 0..<columns {
                let i = y * columns + x
                let base = Double(tones[i])
                let edge = strength == 0 ? 0 : strength * sobel(tones, columns: columns, rows: rows, x: x, y: y)
                let tone = base + (1 - base) * edge
                let density = settings.color ? unit(tone / Double(intensities[i])) : tone
                indices.append(lookup[Int((density * Double(levels)).rounded())])
            }
        }
        return (indices, settings.color ? colors : nil)
    }
}
