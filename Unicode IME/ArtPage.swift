import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct ArtPage: View {
    @State var session = ArtPageSession()
    @Environment(\.locale) private var locale
    @Environment(\.colorScheme) private var scheme
    @Environment(\.hostViewportSize) private var viewport
    @State private var choosingFile = false
    @State private var choosingPhoto = false
    @State private var selection: PhotosPickerItem?
    @State private var dropping = false

    private var l: ArtPageLabels { ArtPageLabels(locale: locale) }

    var body: some View {
        @Bindable var session = session
        GeometryReader { geometry in
            let size = viewport == .zero ? geometry.size : viewport
            if size.width >= 920 {
                HStack(alignment: .top, spacing: 20) {
                    ScrollView {
                        primaryColumn(size, wide: true)
                            .padding(.vertical, 14)
                    }
                    .hostScrollEdge()
                    ScrollView {
                        ArtPageControls(session: session)
                            .padding(.vertical, 14)
                    }
                    .frame(width: min(372, max(340, size.width * 0.31)))
                }
                .frame(maxWidth: 1100)
                .padding(.horizontal, 20)
                .frame(maxWidth: .infinity)
                .safeAreaPadding(.horizontal)
            } else {
                ScrollView {
                    VStack(spacing: 16) {
                        primaryColumn(size, wide: false)
                        ArtPageControls(session: session)
                    }
                    .frame(maxWidth: 700)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 14)
                    .frame(maxWidth: .infinity)
                }
                .scrollDismissesKeyboard(.interactively)
                .hostScrollEdge()
            }
        }
        .foregroundStyle(HostVisuals.ink)
        .onChange(of: scheme, initial: true) { _, value in session.updateBackground(value) }
        .onAppear {
            if session.source == nil, session.opening == nil { session.openSample() }
        }
        .onDisappear { session.stopTransfers() }
        .task(id: session.generation) { await session.render() }
        .onDrop(of: ArtPageSession.importTypes, isTargeted: $dropping, perform: session.accept)
        .overlay { if dropping { dropHint } }
        #if os(macOS)
        .onPasteCommand(of: ArtPageSession.importTypes) { session.accept($0) }
        .onCopyCommand {
            guard session.canUseResult, let result = session.result else { return [] }
            return [NSItemProvider(object: result.text as NSString)]
        }
        #endif
        .photosPicker(isPresented: $choosingPhoto, selection: $selection, matching: .images, preferredItemEncoding: .current)
        .onChange(of: selection) { _, item in
            guard let item else { return }
            selection = nil
            session.openPhoto(item)
        }
        .fileImporter(isPresented: $choosingFile, allowedContentTypes: [.image]) { result in
            switch result {
            case .success(let url): session.openFile(url)
            case .failure: session.transferError = .decode
            }
        }
        .fileExporter(isPresented: $session.saving, document: session.document,
                      contentTypes: [session.document?.contentType ?? .plainText],
                      defaultFilename: "unicode-art") { result in
            session.document = nil
            if case .failure = result { session.transferError = .export }
        } onCancellation: {
            session.document = nil
        }
        .alert(session.transferError.map(l.message) ?? "", isPresented: Binding(
            get: { session.transferError != nil },
            set: { if !$0 { session.transferError = nil } }
        )) { Button(l("好", "OK", "OK"), role: .cancel) {} }
    }

    private func primaryColumn(_ size: CGSize, wide: Bool) -> some View {
        VStack(spacing: wide ? 16 : 10) {
            tools
            ArtPagePreview(session: session, size: size, wide: wide)
            Text(l("支持拖放或粘贴图片，图片仅在本机处理",
                   "Drop or paste an image. Images stay on this device.",
                   "画像のドロップや貼り付けに対応し、端末内で処理します"))
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var tools: some View {
        HStack(spacing: 10) {
            let reset = l("重置全部参数", "Reset all settings", "すべての設定をリセット")
            Button {
                session.reset(scheme)
                HostNotices.shared.show(l("已重置参数", "Settings reset", "設定をリセットしました"))
            } label: {
                Label(reset, systemImage: "arrow.counterclockwise")
            }
            .buttonStyle(HostGlassButtonStyle(shape: .circle))
            .help(reset)
            .accessibilityIdentifier("art-reset")
            Spacer(minLength: 0)
            let paste = l("粘贴图片", "Paste image", "画像を貼り付け")
            PasteButton(supportedContentTypes: ArtPageSession.importTypes) { session.accept($0) }
                .labelStyle(.iconOnly)
                .buttonStyle(HostGlassButtonStyle(shape: .circle))
                .buttonBorderShape(.circle)
                .accessibilityLabel(paste)
                .help(paste)
                .accessibilityIdentifier("art-paste")
            Menu {
                Button(l("照片图库", "Photo Library", "写真ライブラリ"), systemImage: "photo.on.rectangle") {
                    choosingPhoto = true
                }
                Button(l("文件", "Files", "ファイル"), systemImage: "folder") {
                    choosingFile = true
                }
            } label: {
                Label(l("选择图片", "Choose image", "画像を選択"), systemImage: "photo.badge.plus")
                    .lineLimit(1).minimumScaleFactor(0.8)
            }
            .menuStyle(.button)
            .menuIndicator(.hidden)
            .buttonStyle(HostGlassButtonStyle(shape: .capsule))
            .accessibilityIdentifier("art-choose")
        }
    }

    private var dropHint: some View {
        Label(l("松开以导入图片", "Drop an image here", "ここに画像をドロップ"), systemImage: "photo.badge.plus")
            .font(.headline)
            .foregroundStyle(HostVisuals.brandAccent)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(HostVisuals.opaqueCardBackground.opacity(0.9), in: RoundedRectangle(cornerRadius: 24))
            .overlay {
                RoundedRectangle(cornerRadius: 24)
                    .strokeBorder(HostVisuals.brandAccent, style: StrokeStyle(lineWidth: 2, dash: [8]))
            }
            .padding()
            .allowsHitTesting(false)
    }
}
