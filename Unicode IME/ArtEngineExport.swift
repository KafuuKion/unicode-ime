import Foundation
import ImageIO
import UniformTypeIdentifiers

nonisolated extension ArtEngine {
    @concurrent static func export(_ art: ArtResult, format: ArtFormat) async throws -> Data {
        try Task.checkCancellation()
        let grid = art.grid
        let data: Data
        switch format {
        case .txt: data = Data(art.text.utf8)
        case .html: data = try Data(grid.htmlDocument().utf8)
        case .svg: data = try Data(grid.svgDocument().utf8)
        case .png:
            let image = try ArtLines(font: grid.font, glyphs: grid.glyphs).paint(grid, exporting: true)
            let output = NSMutableData()
            guard let destination = CGImageDestinationCreateWithData(output, UTType.png.identifier as CFString, 1, nil)
            else { throw ArtError.export }
            try Task.checkCancellation()
            CGImageDestinationAddImage(destination, image, nil)
            guard CGImageDestinationFinalize(destination) else { throw ArtError.export }
            data = output as Data
        }
        try Task.checkCancellation()
        return data
    }
}

nonisolated private extension ArtRGB {
    static let hex = (0...255).map { value in (value < 16 ? "0" : "") + String(value, radix: 16) }
    var css: String { "#" + Self.hex[Int(r)] + Self.hex[Int(g)] + Self.hex[Int(b)] }
}

nonisolated extension ArtGrid {
    func plainText() throws -> String {
        var text = ""
        text.reserveCapacity(indices.count + rows - 1)
        for row in 0..<rows {
            try Task.checkCancellation()
            if row > 0 { text.append("\n") }
            for i in row * columns..<(row + 1) * columns { text += glyphs[indices[i]] }
        }
        return text
    }

    // Escape individual scalars, including syntax characters followed by combining marks.
    private static func escape(_ text: String) -> String {
        var output = ""
        for scalar in text.unicodeScalars {
            switch scalar {
            case "&": output += "&amp;"
            case "<": output += "&lt;"
            case ">": output += "&gt;"
            case "\"": output += "&quot;"
            case "'": output += "&#39;"
            default: output.unicodeScalars.append(scalar)
            }
        }
        return output
    }

    func htmlDocument() throws -> String {
        let w = Double(cellWidth) / Double(ArtEngine.fontSize)
        let h = Double(cellHeight) / Double(ArtEngine.fontSize)
        let cells = glyphs.map { "<i>\(Self.escape($0))</i>" }
        var html = """
        <!doctype html>
        <html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">\
        <title>ASCII Art (Unicode IME)</title>\
        <style>body{margin:0;background:\(paper.css);color:\(ink(0).css)}pre{margin:auto;width:max-content;white-space:pre;\
        font-size:min(18px,\(100 / (Double(columns) * w))vw);line-height:\(h);font-variant-ligatures:none}\
        i{font-style:normal;display:inline-block;text-align:center;vertical-align:top;width:\(w)em;height:\(h)em}</style>\
        </head><body><pre dir="ltr" style="font-family:\(Self.escape(font.css))">
        """
        for row in 0..<rows {
            try Task.checkCancellation()
            if row > 0 { html += "\n" }
            var previous: ArtRGB?
            for i in row * columns..<(row + 1) * columns {
                let index = indices[i]
                if let color = colors?[i], color != previous, glyphs[index] != " " {
                    if previous != nil { html += "</span>" }
                    html += "<span style=\"color:\(color.css)\">"
                    previous = color
                }
                html += cells[index]
            }
            if previous != nil { html += "</span>" }
        }
        html += "</pre></body></html>\n"
        return html
    }

    func svgDocument() throws -> String {
        func center(_ position: Int, _ cell: Int) -> String {
            String(position * cell + cell / 2) + (cell.isMultiple(of: 2) ? "" : ".5")
        }
        let cells = glyphs.map(Self.escape)
        var svg = """
        <svg xmlns="http://www.w3.org/2000/svg" width="\(width)" height="\(height)" viewBox="0 0 \(width) \(height)">\
        <rect width="100%" height="100%" fill="\(paper.css)"/>\
        <g font-family="\(Self.escape(font.css))" font-size="\(ArtEngine.fontSize)" text-anchor="middle" dominant-baseline="central" fill="\(ink(0).css)">
        """
        for row in 0..<rows {
            try Task.checkCancellation()
            let y = center(row, cellHeight)
            for column in 0..<columns {
                let i = row * columns + column
                let glyph = cells[indices[i]]
                if glyph == " " { continue }
                let color = colors.map { " fill=\"\($0[i].css)\"" } ?? ""
                svg += "<text x=\"\(center(column, cellWidth))\" y=\"\(y)\"\(color)>\(glyph)</text>"
            }
        }
        svg += "</g></svg>\n"
        return svg
    }
}
