import CoreGraphics
import Foundation
import ImageIO
import Testing
import UniformTypeIdentifiers
@testable import Unicode_IME

struct ArtEngineTests {
    @Test("The bundled AVIF produces a nonblank, measured grid and four local exports")
    func sample() async throws {
        let source = try await ArtEngine.sample()
        #expect(source.width == 255 && source.height == 255)
        let settings = ArtSettings()
        #expect(settings.columns == 96 && settings.rows == nil && settings.font == .mono)
        #expect(settings.characters == " .:-=+*#%@" && settings.extra.isEmpty && settings.exclude.isEmpty)
        #expect(settings.color && !settings.invert && settings.contrast == 10 && settings.gamma == 0.8)
        #expect([settings.exposure, settings.shadows, settings.highlights, settings.edges] == [0, 0, 0, 0])
        let art = try await ArtEngine.convert(source, settings: settings)
        #expect(art.columns == 96)
        #expect(art.rows == ArtEngine.automaticRows(width: 255, height: 255, columns: 96,
                                                   cellWidth: art.grid.cellWidth, cellHeight: art.grid.cellHeight))
        #expect(Set(art.grid.indices).count > 2)
        #expect(Set(try ArtEngine.samplePixels(art.preview, columns: 96, rows: art.rows)).count > 2)
        let text = try await ArtEngine.export(art, format: .txt)
        #expect(text == Data(art.text.utf8))
        let lines = art.text.split(separator: "\n", omittingEmptySubsequences: false)
        #expect(lines.count == art.rows && lines.allSatisfy { $0.count == art.columns })
        let html = try await ArtEngine.export(art, format: .html)
        #expect(String(decoding: html, as: UTF8.self).components(separatedBy: "<i>").count == art.rows * art.columns + 1)
        let svg = try await ArtEngine.export(art, format: .svg)
        #expect(String(decoding: svg, as: UTF8.self).contains("viewBox=\"0 0 \(art.grid.width) \(art.grid.height)\""))
        let png = try await ArtEngine.export(art, format: .png)
        let decoded = try await ArtEngine.decode(data: png)
        #expect(decoded.width == art.pngWidth && decoded.height == art.pngHeight)
    }

    @Test("The first spelling survives deduplication, including isolated marks and emoji sequences")
    func characterSet() {
        let family = "👩‍👩‍👦"
        let combining = "e\u{301}"
        let glyphs = ArtEngine.characterSet(" \(combining)🇨🇳\(family)字\n\t\0\u{2028}\u{2066}\u{200b}",
                                            "é字\(family) 🇨🇳β", "字🇨🇳")
        #expect(glyphs.map { Array($0.utf8) } == [" ", combining, family, "β"].map { Array($0.utf8) })
        #expect(ArtEngine.characterSet(combining, "é", "é").isEmpty)
        #expect(ArtEngine.characterSet(" ", "\u{301}", "") == [" ", "\u{301}"])
        var first = ArtSettings()
        first.characters = "é"
        var second = first
        second.characters = combining
        #expect(first != second)
        #expect(ArtPreset.kana.characters.first == "　")
        #expect(ArtPreset.detailed.characters.count == 68)
    }

    @Test("Layout follows measured cells, bounds and stable ink ordering")
    func layout() throws {
        #expect(ArtEngine.automaticRows(width: 255, height: 255, columns: 96, cellWidth: 21, cellHeight: 39) == 52)
        #expect(ArtEngine.automaticRows(width: 940, height: 820, columns: 96, cellWidth: 21, cellHeight: 39) == 45)
        #expect(ArtEngine.automaticRows(width: 1000, height: 1, columns: 1, cellWidth: 20, cellHeight: 40) == 1)
        #expect(ArtEngine.automaticRows(width: 100, height: 300, columns: 320, cellWidth: 20, cellHeight: 40) == 480)
        let lookup = try #require(ArtEngine.densityLookup([0.45, 0.1, 0.2, 0.1]))
        #expect(lookup[0] == 1 && lookup[512] == 2 && lookup[2048] == 0)
        #expect(ArtEngine.densityLookup([0.1, 0.1]) == nil)
        for preset in ArtPreset.allCases where preset != .custom {
            let glyphs = ArtEngine.characterSet(preset.characters, "", "")
            let lines = try ArtLines(font: ArtTypeface(.mono), glyphs: glyphs)
            #expect(lines.coverage.first == 0)
            #expect(ArtEngine.densityLookup(lines.coverage) != nil)
        }
    }

    private func map(_ pixels: [UInt8], change: (inout ArtSettings) -> Void = { _ in }) throws -> ([Int], [ArtRGB]?) {
        var settings = ArtSettings()
        settings.contrast = 0
        settings.gamma = 1
        settings.color = false
        settings.background = .dark
        change(&settings)
        let lookup = try #require(ArtEngine.densityLookup((0...100).map { Double($0) / 100 }))
        return try ArtEngine.mapPixels(pixels, columns: pixels.count / 4, rows: 1, settings: settings, lookup: lookup)
    }

    private func gray(_ levels: UInt8...) -> [UInt8] {
        levels.flatMap { [$0, $0, $0, 255] }
    }

    @Test("Paper, inversion and transparent pixels reproduce Web polarity")
    func polarity() throws {
        let ramp = gray(0, 128, 255)
        let dark = try map(ramp)
        #expect(dark.0 == [0, 50, 100] && dark.1 == nil)
        #expect(try map(ramp) { $0.background = .light }.0 == [100, 50, 0])
        #expect(try map(ramp) { $0.invert = true }.0 == [100, 50, 0])
        #expect(try map(ramp) { $0.invert = true; $0.background = .light }.0 == [0, 50, 100])
        let alpha: [UInt8] = [0, 0, 0, 0, 255, 255, 255, 128, 0, 0, 0, 128]
        #expect(try map(alpha).0 == [0, 50, 0])
        #expect(try map(alpha) { $0.background = .light }.0 == [0, 0, 50])
        #expect(try map(alpha) { $0.invert = true; $0.contrast = 100 }.0 == [0, 0, 50])
    }

    @Test("Exposure, gamma, contrast, shadows, highlights, Sobel and reset")
    func adjustments() throws {
        let ramp = gray(64, 192)
        #expect(try map(ramp) { $0.exposure = 1 }.0 == [50, 100])
        #expect(try map(ramp) { $0.gamma = 2 }.0 == [50, 87])
        #expect(try map(ramp) { $0.contrast = 50 }.0 == [0, 100])
        let shadows = try map(ramp) { $0.shadows = 100 }.0
        let highlights = try map(ramp) { $0.highlights = 100 }.0
        #expect(shadows[0] - 25 > shadows[1] - 75 && highlights[1] - 75 > highlights[0] - 25)
        let edge = gray(0, 0, 128, 128)
        #expect(try map(edge).0 == [0, 0, 50, 50])
        #expect(try map(edge) { $0.edges = 50 }.0 == [0, 25, 63, 50])
        #expect(try map(edge) { $0.edges = 100 }.0 == [0, 50, 75, 50])
        #expect(try map(gray(128)) { $0.edges = 100 }.0 == [50])
        var settings = ArtSettings()
        settings.columns = 227
        settings.edges = 68
        settings.gamma = 1.5
        settings.resetTone()
        #expect(settings.columns == 227 && settings.edges == 0 && settings.gamma == 0.8)
    }

    @Test("Faint colors stay legible against black and white paper")
    func colors() throws {
        let dark = try map([0, 0, 255, 255, 128, 128, 128, 255]) { $0.color = true }
        #expect(dark.1 == [ArtRGB(r: 90, g: 90, b: 255), .white])
        #expect(dark.0[0] > 10)
        let light = try map([255, 255, 0, 255, 128, 128, 128, 255]) { $0.color = true; $0.background = .light }
        #expect(light.1 == [ArtRGB(r: 165, g: 165, b: 0), .black])
        #expect(light.0[0] > 10)
    }

    @Test("Text keeps boundary spaces, markup escapes user glyphs and groups color runs")
    func documents() throws {
        let red = ArtRGB(r: 255, g: 3, b: 16)
        let grid = try ArtGrid(columns: 3, rows: 2, cellWidth: 24, cellHeight: 40,
                               font: ArtTypeface(.local, name: "Courier New"),
                               glyphs: [" ", "<", "&", "👩‍💻", "\""], indices: [0, 1, 2, 3, 4, 0],
                               colors: [.black, red, red, ArtRGB(r: 0, g: 200, b: 255), .white, .black],
                               background: .dark)
        #expect(try grid.plainText() == " <&\n👩‍💻\" ")
        let html = try grid.htmlDocument()
        #expect(html.contains("<i> </i><span style=\"color:#ff0310\"><i>&lt;</i><i>&amp;</i></span>\n"))
        #expect(html.contains("font-family:&quot;Courier New&quot;, monospace"))
        #expect(html.contains("default-src 'none'"))
        let svg = try grid.svgDocument()
        #expect(svg.contains("viewBox=\"0 0 72 80\""))
        #expect(svg.contains("<text x=\"36\" y=\"20\" fill=\"#ff0310\">&lt;</text>"))
        #expect(svg.contains("<text x=\"12\" y=\"60\" fill=\"#00c8ff\">👩‍💻</text>"))
        #expect(svg.components(separatedBy: "<text ").count == 5)
        #expect(try ArtTypeface(.local, name: "  思源黑体 CN  ").css == "\"思源黑体 CN\", monospace")
        #expect(throws: ArtError.invalidFont) { try ArtTypeface(.local, name: "\";}body{color:red}") }
        #expect(throws: ArtError.invalidFont) { try ArtTypeface(.local, name: "url(https://example.com)") }
        #expect(throws: ArtError.missingFont) { try ArtTypeface(.local, name: "AbsentUnicodeIMEFamily").resolve() }
    }

    @Test("ImageIO honors orientation, retains original dimensions and bounds the working image")
    func thumbnail() async throws {
        let context = try ArtEngine.bitmap(width: 3000, height: 120)
        context.setFillColor(gray: 0.5, alpha: 1)
        context.fill(CGRect(x: 0, y: 0, width: 3000, height: 120))
        let image = try #require(context.makeImage())
        let data = NSMutableData()
        let destination = try #require(CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil))
        CGImageDestinationAddImage(destination, image, [kCGImagePropertyOrientation: 6] as CFDictionary)
        try #require(CGImageDestinationFinalize(destination))
        let source = try await ArtEngine.decode(data: data as Data)
        #expect(source.width == 120 && source.height == 3000)
        #expect(source.image.width == 96 && source.image.height == 2400)
        await #expect(throws: ArtError.decode) { try await ArtEngine.decode(data: Data([0, 1, 2])) }
        await #expect(throws: ArtError.tooLarge) { try await ArtEngine.decode(data: Data(count: ArtEngine.maxBytes + 1)) }
    }

    @Test("Maximum grid, independent preview and PNG budgets, validation and cancellation")
    func limits() async throws {
        let context = try ArtEngine.bitmap(width: 1, height: 3)
        let image = try #require(context.makeImage())
        let source = ArtSource(width: 1, height: 3, image: image)
        var settings = ArtSettings()
        settings.columns = 320
        let glyphs = ArtEngine.characterSet(settings.characters, "", "")
        let measured = try ArtLines(font: ArtTypeface(.mono), glyphs: glyphs)
        let expected = ArtEngine.automaticRows(width: 1, height: 3, columns: 320,
                                               cellWidth: measured.width, cellHeight: measured.height)
        await #expect(throws: ArtError.tall(expected)) { try await ArtEngine.convert(source, settings: settings) }
        settings.rows = 240
        let art = try await ArtEngine.convert(source, settings: settings)
        #expect(art.text.count == 320 * 240 + 239)
        #expect(max(art.preview.width, art.preview.height) <= 2304 && art.preview.width * art.preview.height <= 4_000_000)
        #expect(max(art.pngWidth, art.pngHeight) <= 4096 && art.pngWidth * art.pngHeight <= 12_000_000)
        settings.characters = "\t "
        await #expect(throws: ArtError.few) { try await ArtEngine.convert(source, settings: settings) }
        settings.characters = " \u{A0}"
        await #expect(throws: ArtError.flat) { try await ArtEngine.convert(source, settings: settings) }
        settings.characters = (0...512).map { String(Unicode.Scalar(0x4E00 + $0)!) }.joined()
        await #expect(throws: ArtError.many) { try await ArtEngine.convert(source, settings: settings) }
        let task = Task {
            withUnsafeCurrentTask { $0?.cancel() }
            return try await ArtEngine.convert(source, settings: ArtSettings())
        }
        await #expect(throws: CancellationError.self) { try await task.value }
    }
}
