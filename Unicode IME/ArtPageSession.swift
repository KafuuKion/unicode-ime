import CoreTransferable
import Foundation
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// Kept by the window while navigating between tools. Images and settings stay in memory.
@MainActor @Observable
final class ArtPageSession {
    enum Mode: CaseIterable { case art, source }
    enum Panel: CaseIterable { case layout, characters, tone }

    var panel = Panel.layout
    var mode = Mode.art
    var preset = ArtPreset.simple
    var customCharacters = ArtPreset.simple.characters
    var followsScheme = true
    var settings = ArtSettings() {
        didSet { if settings != oldValue { invalidate() } }
    }

    private(set) var measuredRows = 52
    private(set) var source: ArtSource?
    private(set) var hasUserImage = false
    private(set) var generation = 0
    private(set) var preview: CGImage?
    private(set) var result: ArtResult?
    private(set) var renderError: ArtError?
    private(set) var opening: Task<Void, Never>?
    private(set) var exporting: Task<Void, Never>?
    @ObservationIgnored private var transfer: Progress?
    var transferError: ArtError?
    var document: ArtExportDocument?
    var saving = false

    var image: CGImage? { mode == .source ? source?.image : preview }
    var canUseResult: Bool { result != nil && opening == nil && exporting == nil }
    var rows: Int { settings.rows ?? measuredRows }

    func updateBackground(_ scheme: ColorScheme) {
        if followsScheme { settings.background = scheme == .dark ? .dark : .light }
    }

    func reset(_ scheme: ColorScheme) {
        followsScheme = true
        preset = .simple
        customCharacters = preset.characters
        settings = ArtSettings(background: scheme == .dark ? .dark : .light)
        mode = .art
    }

    func selectPreset(_ value: ArtPreset) {
        preset = value
        settings.characters = value == .custom ? customCharacters : value.characters
    }

    // Keep the previous raster while a slider moves, but never copy or save stale output.
    private func invalidate() {
        exporting?.cancel()
        exporting = nil
        result = nil
        renderError = nil
        mode = .art
        generation += 1
    }

    func render() async {
        guard let source, result == nil, renderError == nil else { return }
        let request = generation
        do {
            if preview != nil { try await Task.sleep(for: .milliseconds(65)) }
            guard !Task.isCancelled, generation == request else { return }
            let output = try await ArtEngine.convert(source, settings: settings)
            guard !Task.isCancelled, generation == request else { return }
            result = output
            preview = output.preview
            measuredRows = output.rows
        } catch {
            guard !Task.isCancelled, generation == request else { return }
            preview = nil
            renderError = error as? ArtError ?? .render
        }
    }

    func stopTransfers() {
        opening?.cancel()
        opening = nil
        transfer?.cancel()
        transfer = nil
        exporting?.cancel()
        exporting = nil
    }

    func openSample() {
        source = nil
        preview = nil
        hasUserImage = false
        invalidate()
        open(userImage: false) { try await ArtEngine.sample() }
    }

    func openFile(_ url: URL) {
        open { try await ArtEngine.decode(url: url) }
    }

    func openPhoto(_ item: PhotosPickerItem) {
        open {
            guard let photo = try await item.loadTransferable(type: ArtImportedImage.self) else {
                throw ArtError.decode
            }
            return photo.source
        }
    }

    static let importTypes: [UTType] = [.image, .fileURL]

    @discardableResult
    func accept(_ providers: [NSItemProvider]) -> Bool {
        guard let provider = providers.first(where: { item in
            Self.importTypes.contains { item.hasItemConformingToTypeIdentifier($0.identifier) }
        }) else { return false }
        open {
            let image: ArtImportedImage = try await withCheckedThrowingContinuation { continuation in
                self.transfer = provider.loadTransferable(type: ArtImportedImage.self) { result in
                    continuation.resume(with: result)
                }
            }
            return image.source
        }
        return true
    }

    private func open(userImage: Bool = true, _ load: @escaping @MainActor () async throws -> ArtSource) {
        stopTransfers()
        opening = Task {
            guard !Task.isCancelled else { return }
            do {
                let picture = try await load()
                guard !Task.isCancelled else { return }
                source = picture
                hasUserImage = userImage
                preview = nil
                invalidate()
            } catch {
                guard !Task.isCancelled else { return }
                transferError = error as? ArtError ?? .decode
            }
            transfer = nil
            opening = nil
        }
    }

    func export(_ format: ArtFormat) {
        guard canUseResult, let result else { return }
        exporting = Task {
            do {
                let data = try await ArtEngine.export(result, format: format)
                guard !Task.isCancelled else { return }
                document = ArtExportDocument(data: data, format: format)
                saving = true
            } catch {
                guard !Task.isCancelled else { return }
                transferError = .export
            }
            exporting = nil
        }
    }
}

// Decode the provider's temporary file inside its access scope, before it expires.
private nonisolated struct ArtImportedImage: Transferable {
    let source: ArtSource

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .image) { file in
            try await Self(source: ArtEngine.decode(url: file.file))
        }
        DataRepresentation(importedContentType: .image) { data in
            try await Self(source: ArtEngine.decode(data: data))
        }
        DataRepresentation(importedContentType: .fileURL) { data in
            guard let url = URL(dataRepresentation: data, relativeTo: nil), url.isFileURL else {
                throw ArtError.decode
            }
            return try await Self(source: ArtEngine.decode(url: url))
        }
    }
}

nonisolated struct ArtExportDocument: FileDocument {
    static let readableContentTypes: [UTType] = [.plainText, .html, .png, .svg]
    let data: Data
    let format: ArtFormat

    var contentType: UTType {
        switch format {
        case .txt: .plainText
        case .html: .html
        case .png: .png
        case .svg: .svg
        }
    }

    init(data: Data, format: ArtFormat) {
        self.data = data
        self.format = format
    }

    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents,
              let name = configuration.contentType.preferredFilenameExtension,
              let format = ArtFormat(rawValue: name) else { throw CocoaError(.fileReadCorruptFile) }
        self.init(data: data, format: format)
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}
