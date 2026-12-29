import Foundation

private struct Fixture: Decodable {
    let columns: Int
    let rows: Int
    let coverage: [Double]
    let pixels: [UInt8]
    let runs: [Parameters]

    struct Parameters: Decodable {
        let exposure, contrast, gamma, highlights, shadows, edges: Double
        let invert, color: Bool
        let background: String
    }
}

private struct Result: Encodable {
    let indices: [Int]
    let colors: [UInt8]
}

@main struct Compare {
    static func main() throws {
        let data = FileHandle.standardInput.readDataToEndOfFile()
        let input = try JSONDecoder().decode(Fixture.self, from: data)
        guard let lookup = ArtEngine.densityLookup(input.coverage) else { throw ArtError.flat }
        let results = try input.runs.map { run in
            var settings = ArtSettings()
            settings.exposure = run.exposure
            settings.contrast = run.contrast
            settings.gamma = run.gamma
            settings.highlights = run.highlights
            settings.shadows = run.shadows
            settings.edges = run.edges
            settings.invert = run.invert
            settings.color = run.color
            guard let background = ArtBackground(rawValue: run.background) else { throw ArtError.render }
            settings.background = background
            let mapped = try ArtEngine.mapPixels(input.pixels, columns: input.columns, rows: input.rows,
                                                 settings: settings, lookup: lookup)
            return Result(indices: mapped.indices, colors: (mapped.colors ?? []).flatMap { [$0.r, $0.g, $0.b] })
        }
        FileHandle.standardOutput.write(try JSONEncoder().encode(results))
    }
}
