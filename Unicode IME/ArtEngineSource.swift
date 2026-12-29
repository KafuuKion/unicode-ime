import CoreGraphics
import Foundation
import ImageIO

nonisolated extension ArtEngine {
    @concurrent static func sample() async throws -> ArtSource {
        guard let url = Bundle.main.url(forResource: "sample", withExtension: "avif") else { throw ArtError.decode }
        return try decodeFile(url)
    }

    @concurrent static func decode(url: URL) async throws -> ArtSource {
        try decodeFile(url)
    }

    // File representations supplied by NSItemProvider expire when its background callback returns.
    static func decodeFile(_ url: URL) throws -> ArtSource {
        try Task.checkCancellation()
        guard url.isFileURL else { throw ArtError.decode }
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        do {
            let resource = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
            guard resource.isRegularFile == true else { throw ArtError.decode }
            if let size = resource.fileSize, size > maxBytes { throw ArtError.tooLarge }
            let file = try FileHandle(forReadingFrom: url)
            defer { try? file.close() }
            var data = Data()
            while let chunk = try file.read(upToCount: min(524_288, maxBytes + 1 - data.count)), !chunk.isEmpty {
                try Task.checkCancellation()
                data.append(chunk)
                if data.count > maxBytes { throw ArtError.tooLarge }
            }
            return try thumbnail(data)
        } catch let error as ArtError {
            throw error
        } catch {
            try Task.checkCancellation()
            throw ArtError.decode
        }
    }

    @concurrent static func decode(data: Data) async throws -> ArtSource { try thumbnail(data) }

    private static func thumbnail(_ data: Data) throws -> ArtSource {
        try Task.checkCancellation()
        guard data.count <= maxBytes else { throw ArtError.tooLarge }
        let options = [kCGImageSourceShouldCache: false] as CFDictionary
        guard let source = CGImageSourceCreateWithData(data as CFData, options),
              let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              let width = props[kCGImagePropertyPixelWidth] as? Int,
              let height = props[kCGImagePropertyPixelHeight] as? Int,
              width > 0, height > 0 else { throw ArtError.decode }
        let rotated = (5...8).contains(props[kCGImagePropertyOrientation] as? Int ?? 1)
        let thumbnailOptions: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: min(2400, max(width, height))
        ]
        try Task.checkCancellation()
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, thumbnailOptions as CFDictionary),
              image.width > 0, image.height > 0 else { throw ArtError.decode }
        try Task.checkCancellation()
        return ArtSource(width: rotated ? height : width, height: rotated ? width : height, image: image)
    }

    static func bitmap(width: Int, height: Int) throws -> CGContext {
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                      bytesPerRow: width * 4, space: space,
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
                                          | CGBitmapInfo.byteOrder32Big.rawValue) else { throw ArtError.render }
        return context
    }

    static func samplePixels(_ source: CGImage, columns: Int, rows: Int) throws -> [UInt8] {
        var image = source
        // Each reduction covers at most 2x per axis so small cells sample the entire source region.
        while image.width > 2 * columns || image.height > 2 * rows {
            try Task.checkCancellation()
            let w = max(min(columns, image.width), (image.width + 1) / 2)
            let h = max(min(rows, image.height), (image.height + 1) / 2)
            let stage = try bitmap(width: w, height: h)
            stage.interpolationQuality = .medium
            stage.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
            guard let reduced = stage.makeImage() else { throw ArtError.render }
            image = reduced
        }
        try Task.checkCancellation()
        let context = try bitmap(width: columns, height: rows)
        context.interpolationQuality = .high
        context.draw(image, in: CGRect(x: 0, y: 0, width: columns, height: rows))
        guard let data = context.data else { throw ArtError.render }
        var pixels = Array(UnsafeRawBufferPointer(start: data, count: columns * rows * 4))
        // Core Graphics resamples premultiplied RGBA. The Web tone curve uses straight RGB.
        for i in stride(from: 0, to: pixels.count, by: 4) {
            let alpha = Int(pixels[i + 3])
            if alpha == 0 || alpha == 255 { continue }
            for j in i..<i + 3 {
                pixels[j] = UInt8(clamping: (Int(pixels[j]) * 255 + alpha / 2) / alpha)
            }
        }
        return pixels
    }
}
