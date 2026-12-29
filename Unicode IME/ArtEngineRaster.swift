import CoreGraphics
import CoreText
import Foundation
#if os(macOS)
import AppKit
#else
import UIKit
#endif

nonisolated struct ArtTypeface: Sendable {
    let kind: ArtFont
    let name: String

    init(_ kind: ArtFont, name: String = "") throws {
        self.kind = kind
        self.name = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if kind == .local {
            guard !self.name.isEmpty, self.name.utf16.count <= ArtEngine.maxFontName,
                  self.name.unicodeScalars.allSatisfy({ scalar in
                      switch scalar.properties.generalCategory {
                      case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter,
                           .decimalNumber, .letterNumber, .otherNumber, .nonspacingMark, .spacingMark, .enclosingMark:
                          true
                      default:
                          " ._()-".unicodeScalars.contains(scalar)
                      }
                  }) else { throw ArtError.invalidFont }
        }
    }

    var css: String {
        switch kind {
        case .mono: "ui-monospace, \"SFMono-Regular\", Menlo, Consolas, monospace"
        case .courier: "\"Courier New\", Courier, monospace"
        case .system: "system-ui, sans-serif"
        case .serif: "Georgia, \"Times New Roman\", serif"
        case .local: "\"\(name)\", monospace"
        }
    }

    func resolve() throws -> CTFont {
        let size = CGFloat(ArtEngine.fontSize)
        #if os(macOS)
        typealias SystemFont = NSFont
        #else
        typealias SystemFont = UIFont
        #endif
        switch kind {
        case .mono: return SystemFont.monospacedSystemFont(ofSize: size, weight: .regular) as CTFont
        case .system: return SystemFont.systemFont(ofSize: size) as CTFont
        case .courier, .serif, .local: break
        }
        let candidates = kind == .courier ? ["Courier New", "Courier"] : kind == .serif ? ["Georgia", "Times New Roman"] : [name]
        var options: CTFontOptions = [.preventAutoDownload]
        #if os(macOS)
        options.insert(.preventAutoActivation)
        #endif
        for candidate in candidates {
            let font = CTFontCreateWithNameAndOptions(candidate as CFString, size, nil, options)
            // Core Text can substitute a default font even for a nonexistent family.
            let names = [CTFontCopyFamilyName(font), CTFontCopyPostScriptName(font),
                         CTFontCopyFullName(font), CTFontCopyDisplayName(font)]
            if names.contains(where: { ($0 as String).caseInsensitiveCompare(candidate) == .orderedSame }) {
                return font
            }
        }
        if kind == .courier { return SystemFont.monospacedSystemFont(ofSize: size, weight: .regular) as CTFont }
        throw ArtError.missingFont
    }
}

// Core Text layout objects stay inside one rendering task. PNG export recreates them from the grid.
nonisolated struct ArtLines {
    private let lines: [CTLine]
    private let origins: [CGPoint]
    let width: Int
    let height: Int
    let coverage: [Double]

    init(font: ArtTypeface, glyphs: [String]) throws {
        let typeface = try font.resolve()
        let attributes: [NSAttributedString.Key: Any] = [
            .init(kCTFontAttributeName as String): typeface,
            .init(kCTForegroundColorFromContextAttributeName as String): true
        ]
        let scratch = try ArtEngine.bitmap(width: 96, height: 96)
        scratch.setShouldSmoothFonts(false)
        let size = CGFloat(ArtEngine.fontSize)
        var lines: [CTLine] = [], origins: [CGPoint] = [], ink: [Double] = []
        var maxWidth = 1, maxHeight = 1
        var blockCenter: CGFloat?
        for glyph in glyphs {
            try Task.checkCancellation()
            let line = CTLineCreateWithAttributedString(NSAttributedString(string: glyph, attributes: attributes))
            var ascent: CGFloat = 0, descent: CGFloat = 0
            let advance = CTLineGetTypographicBounds(line, &ascent, &descent, nil)
            scratch.textPosition = .zero
            let bounds = CTLineGetImageBounds(line, scratch)
            let block = glyph.unicodeScalars.count == 1 && (0x2580...0x259f).contains(glyph.unicodeScalars.first!.value)
            if block && blockCenter == nil {
                // Align partial blocks to the full block's baseline so adjacent rows tile.
                let full = CTLineCreateWithAttributedString(NSAttributedString(string: "█", attributes: attributes))
                blockCenter = CTLineGetImageBounds(full, scratch).midY
            }
            let middle = block ? (blockCenter ?? bounds.midY) : (ascent - descent) / 2
            let origin = CGPoint(x: -advance / 2, y: -middle)
            let inkWidth = bounds.isEmpty ? 0 : 2 * max(advance / 2 - bounds.minX, bounds.maxX - advance / 2)
            let inkHeight = bounds.isEmpty ? 0 : 2 * max(middle - bounds.minY, bounds.maxY - middle)
            let width = max(1, advance, block ? 0 : inkWidth + 1)
            let height: CGFloat
            if glyph.first?.isWhitespace == true {
                height = 1
            } else if block {
                height = max(size, bounds.height)
            } else {
                height = max(size * 1.2, inkHeight + 1, ascent + descent)
            }
            maxWidth = max(maxWidth, Int(ceil(width)))
            maxHeight = max(maxHeight, Int(ceil(height)))
            lines.append(line)
            origins.append(origin)
            ink.append(try Self.measure(line, origin: origin, width: inkWidth, height: inkHeight, in: scratch))
        }
        self.lines = lines
        self.origins = origins
        width = maxWidth
        height = maxHeight
        coverage = ink.map { $0 / Double(maxWidth * maxHeight) }
    }

    private static func measure(_ line: CTLine, origin: CGPoint, width: CGFloat, height: CGFloat,
                                in context: CGContext) throws -> Double {
        let scale = min(1, 92 / max(width, height))
        let w = min(96, Int(ceil(width * scale)) + 4)
        let h = min(96, Int(ceil(height * scale)) + 4)
        context.clear(CGRect(x: 0, y: 0, width: w, height: h))
        context.saveGState()
        context.translateBy(x: CGFloat(w) / 2, y: CGFloat(h) / 2)
        context.scaleBy(x: scale, y: scale)
        context.textPosition = origin
        CTLineDraw(line, context)
        context.restoreGState()
        guard let data = context.data else { throw ArtError.render }
        let raw = UnsafeRawBufferPointer(start: data, count: context.bytesPerRow * context.height)
        var alpha = 0
        for y in (context.height - h)..<context.height {
            let row = y * context.bytesPerRow
            for x in 0..<w { alpha += Int(raw[row + 4 * x + 3]) }
        }
        return Double(alpha) / (255 * scale * scale)
    }

    func paint(_ grid: ArtGrid, exporting: Bool) throws -> CGImage {
        try Task.checkCancellation()
        let (w, h) = grid.rasterSize(exporting: exporting)
        let context = try ArtEngine.bitmap(width: w, height: h)
        func setColor(_ color: ArtRGB) {
            context.setFillColor(red: CGFloat(color.r) / 255, green: CGFloat(color.g) / 255,
                                 blue: CGFloat(color.b) / 255, alpha: 1)
        }
        setColor(grid.paper)
        context.fill(CGRect(x: 0, y: 0, width: w, height: h))
        context.scaleBy(x: CGFloat(w) / CGFloat(grid.width), y: CGFloat(h) / CGFloat(grid.height))
        context.setShouldSmoothFonts(false)
        setColor(grid.ink(0))
        for y in 0..<grid.rows {
            try Task.checkCancellation()
            let centerY = (CGFloat(grid.rows - y) - 0.5) * CGFloat(grid.cellHeight)
            for x in 0..<grid.columns {
                let index = y * grid.columns + x
                let glyph = grid.indices[index]
                if grid.glyphs[glyph] == " " { continue }
                if let colors = grid.colors { setColor(colors[index]) }
                let centerX = (CGFloat(x) + 0.5) * CGFloat(grid.cellWidth)
                context.textPosition = CGPoint(x: centerX + origins[glyph].x, y: centerY + origins[glyph].y)
                CTLineDraw(lines[glyph], context)
            }
        }
        guard let image = context.makeImage() else { throw ArtError.render }
        return image
    }
}
