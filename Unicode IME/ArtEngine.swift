import CoreGraphics
import Foundation

nonisolated enum ArtBackground: String, CaseIterable, Sendable { case light, dark }
nonisolated enum ArtFont: String, CaseIterable, Sendable { case mono, courier, system, serif, local }
nonisolated enum ArtFormat: String, CaseIterable, Sendable { case txt, html, png, svg }

nonisolated enum ArtPreset: String, CaseIterable, Sendable {
    case simple, detailed, blocks, dots, binary, kana, custom

    var characters: String {
        switch self {
        case .simple: " .:-=+*#%@"
        case .detailed: " .'\u{60}^\",:;Il!i~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"
        case .blocks: " ░▒▓█"
        case .dots: " ⠁⠃⠇⡇⡗⡷⡿⣿"
        case .binary: " 01"
        case .kana: "　ノイクフタツテオカメホネキサヲワヨロミハムマアリナセモルヌチレケヒトスン"
        case .custom: ""
        }
    }
}

nonisolated enum ArtError: Error, Equatable {
    case few, many, tall(Int), flat, invalidFont, missingFont, tooLarge, decode, render, export
}

nonisolated struct ArtSettings: Hashable, Sendable {
    var columns = 96
    var rows: Int?
    var font = ArtFont.mono
    var name = ""
    var characters = ArtPreset.simple.characters
    var extra = ""
    var exclude = ""
    var exposure = 0.0
    var contrast = 10.0
    var gamma = 0.8
    var highlights = 0.0
    var shadows = 0.0
    var edges = 0.0
    var invert = false
    var color = true
    var background = ArtBackground.light

    mutating func resetTone() {
        let defaults = Self()
        exposure = defaults.exposure
        contrast = defaults.contrast
        gamma = defaults.gamma
        highlights = defaults.highlights
        shadows = defaults.shadows
        edges = defaults.edges
    }

    // A different spelling of a canonically equivalent character must refresh copied text.
    static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.columns == rhs.columns && lhs.rows == rhs.rows && lhs.font == rhs.font && lhs.name == rhs.name
            && lhs.characters.utf8.elementsEqual(rhs.characters.utf8)
            && lhs.extra.utf8.elementsEqual(rhs.extra.utf8) && lhs.exclude.utf8.elementsEqual(rhs.exclude.utf8)
            && lhs.exposure == rhs.exposure && lhs.contrast == rhs.contrast && lhs.gamma == rhs.gamma
            && lhs.highlights == rhs.highlights && lhs.shadows == rhs.shadows && lhs.edges == rhs.edges
            && lhs.invert == rhs.invert && lhs.color == rhs.color && lhs.background == rhs.background
    }
}

nonisolated struct ArtSource: Sendable {
    let width: Int
    let height: Int
    let image: CGImage
}

nonisolated struct ArtResult: Sendable {
    let grid: ArtGrid
    let preview: CGImage
    let text: String
    var columns: Int { grid.columns }
    var rows: Int { grid.rows }
    var pngWidth: Int { grid.rasterSize(exporting: true).width }
    var pngHeight: Int { grid.rasterSize(exporting: true).height }
}

// All four formats use the same actual cell positions, indices, spelling and ink colors.
nonisolated struct ArtGrid: Sendable {
    let columns: Int
    let rows: Int
    let cellWidth: Int
    let cellHeight: Int
    let font: ArtTypeface
    let glyphs: [String]
    let indices: [Int]
    let colors: [ArtRGB]?
    let background: ArtBackground

    var width: Int { columns * cellWidth }
    var height: Int { rows * cellHeight }
    var paper: ArtRGB { background == .dark ? .black : .white }
    func ink(_ index: Int) -> ArtRGB { colors?[index] ?? (background == .dark ? .white : .black) }

    func rasterSize(exporting: Bool) -> (width: Int, height: Int) {
        let longest = exporting ? 4096.0 : 2304.0
        let area = exporting ? 12_000_000.0 : 4_000_000.0
        let scale = min(1, longest / Double(max(width, height)), sqrt(area / (Double(width) * Double(height))))
        return (max(1, Int(Double(width) * scale)), max(1, Int(Double(height) * scale)))
    }
}

nonisolated enum ArtEngine {
    static let maxBytes = 40 * 1024 * 1024
    static let maxCharacters = 4096
    static let maxFontName = 80
    static let maxGlyphs = 512
    static let maxColumns = 320
    static let maxRows = 240
    static let fontSize = 32

    static func characterSet(_ characters: String, _ extra: String, _ exclude: String) -> [String] {
        // Character equality applies canonical equivalence while the output keeps the first spelling.
        var blocked = Set(exclude)
        var result: [String] = []
        for text in [characters, extra] {
            for glyph in text {
                let scalars = glyph.unicodeScalars
                guard !scalars.allSatisfy({ $0.properties.isDefaultIgnorableCodePoint }),
                      !scalars.contains(where: {
                          $0.properties.generalCategory == .control || $0.properties.isBidiControl
                              || $0.value == 0x2028 || $0.value == 0x2029
                      }), blocked.insert(glyph).inserted else { continue }
                result.append(String(glyph))
            }
        }
        return result
    }

    static func automaticRows(width: Int, height: Int, columns: Int, cellWidth: Int, cellHeight: Int) -> Int {
        let rows = Double(height) / Double(width) * Double(columns) * Double(cellWidth) / Double(cellHeight)
        return max(1, Int(rows.rounded()))
    }

    @concurrent static func convert(_ source: ArtSource, settings: ArtSettings) async throws -> ArtResult {
        try Task.checkCancellation()
        let font = try ArtTypeface(settings.font, name: settings.name)
        let glyphs = characterSet(settings.characters, settings.extra, settings.exclude)
        guard glyphs.count >= 2 else { throw ArtError.few }
        guard glyphs.count <= maxGlyphs else { throw ArtError.many }
        let columns = settings.columns
        guard (1...maxColumns).contains(columns), settings.gamma > 0 else { throw ArtError.render }
        let lines = try ArtLines(font: font, glyphs: glyphs)
        let rows = settings.rows ?? automaticRows(width: source.image.width, height: source.image.height,
                                                 columns: columns, cellWidth: lines.width, cellHeight: lines.height)
        guard rows <= maxRows else { throw ArtError.tall(rows) }
        guard rows > 0 else { throw ArtError.render }
        guard let lookup = densityLookup(lines.coverage) else { throw ArtError.flat }
        let pixels = try samplePixels(source.image, columns: columns, rows: rows)
        let mapped = try mapPixels(pixels, columns: columns, rows: rows, settings: settings, lookup: lookup)
        let grid = ArtGrid(columns: columns, rows: rows, cellWidth: lines.width, cellHeight: lines.height,
                           font: font, glyphs: glyphs, indices: mapped.indices,
                           colors: mapped.colors, background: settings.background)
        let preview = try lines.paint(grid, exporting: false)
        return try ArtResult(grid: grid, preview: preview, text: grid.plainText())
    }
}
