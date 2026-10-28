import SwiftUI
import ImageIO

/// Optional resources copied by scripts/prepare-native-local-art.mjs; absent in a public checkout.
enum HostLocalArtwork {
    static let character: CGImage? = {
        guard let url = Bundle.main.url(forResource: "native-snow-miku-character", withExtension: "webp"),
              let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return CGImageSourceCreateImageAtIndex(source, 0, nil)
    }()
    private static let columns = 48
    private static let rows = 62
    private static let outline: [Bool]? = {
        guard let image = character else { return nil }
        var rgba = [UInt8](repeating: 0, count: columns * rows * 4)
        let success = rgba.withUnsafeMutableBytes { bytes -> Bool in
            guard let context = CGContext(data: bytes.baseAddress, width: columns, height: rows, bitsPerComponent: 8, bytesPerRow: columns * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            context.translateBy(x: 0, y: CGFloat(rows)); context.scaleBy(x: 1, y: -1)
            context.draw(image, in: CGRect(x: 0, y: 0, width: columns, height: rows))
            return true
        }
        guard success else { return nil }
        return (0..<columns * rows).map { rgba[$0 * 4 + 3] > 40 }
    }()

    static func covers(x: CGFloat, y: CGFloat, radius: CGFloat) -> Bool {
        guard character != nil else { return false }
        let left: CGFloat = 2505, top: CGFloat = 310, width: CGFloat = 1251.5, height: CGFloat = 1620
        guard x + radius >= left, x - radius <= left + width, y + radius >= top, y - radius <= top + height else { return false }
        guard let outline else { return true }
        let cellWidth = width / CGFloat(columns), cellHeight = height / CGFloat(rows)
        let firstColumn = max(0, Int(floor((x - radius - left) / cellWidth))), lastColumn = min(columns - 1, Int(floor((x + radius - left) / cellWidth)))
        let firstRow = max(0, Int(floor((y - radius - top) / cellHeight))), lastRow = min(rows - 1, Int(floor((y + radius - top) / cellHeight)))
        guard firstColumn <= lastColumn, firstRow <= lastRow else { return false }
        for row in firstRow...lastRow {
            for col in firstColumn...lastColumn where outline[row * columns + col] {
                let nx = min(max(x, left + CGFloat(col) * cellWidth), left + CGFloat(col + 1) * cellWidth)
                let ny = min(max(y, top + CGFloat(row) * cellHeight), top + CGFloat(row + 1) * cellHeight)
                if hypot(nx - x, ny - y) < radius { return true }
            }
        }
        return false
    }
}

struct HostLocalCharacter: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        if let image = HostLocalArtwork.character {
            GeometryReader { geometry in
                let size = geometry.size
                let scale = min(size.height, size.width * 2160 / 1419) / 2160
                let fit = min(1, size.width * 2160 / 1419 / max(1, size.height))
                let compact = scheme == .dark ? 0.32 : 0.4
                let opacity = min(1, max(compact, 1 - (1 - fit) * (1 - compact) / 0.3))
                Image(decorative: image, scale: 1)
                    .resizable()
                    .frame(width: 1251.5 * scale, height: 1620 * scale)
                    .position(x: size.width + (2505 + 1251.5 / 2 - 3840) * scale, y: size.height + (310 + 1620 / 2 - 2160) * scale)
                    .opacity(opacity)
            }
            .clipped()
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }
}
