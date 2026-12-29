import SwiftUI

struct ArtPagePreview: View {
    @Bindable var session: ArtPageSession
    let size: CGSize
    let wide: Bool
    @Environment(\.locale) private var locale
    @State private var enlarged: ArtZoomImage?

    private var l: ArtPageLabels { ArtPageLabels(locale: locale) }
    private var compact: Bool { size.width < 420 }

    var body: some View {
        VStack(spacing: 10) {
            if let source = session.source {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 3) {
                        metadata(source)
                        Spacer(minLength: 0)
                        modes.frame(width: compact ? 166 : 176)
                    }
                    VStack(spacing: 6) {
                        metadata(source)
                        modes
                    }
                }
            }
            stage
            actions
        }
        .padding(wide ? 16 : 10)
        .hostGlassCard(cornerRadius: 24)
        .sheet(item: $enlarged) { image in
            ArtZoomView(item: image)
                .presentationSizing(.page)
        }
    }

    private func metadata(_ source: ArtSource) -> some View {
        let dimensions = "\(source.width) × \(source.height)"
        return HStack(spacing: 6) {
            if size.width >= 365 || !session.hasUserImage {
                Image(decorative: source.image, scale: 1)
                    .resizable().scaledToFill()
                    .frame(width: compact ? 34 : 44, height: compact ? 34 : 44)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
            }
            Text(dimensions)
                .font(.system(compact ? .footnote : .callout, weight: .semibold))
                .foregroundStyle(.secondary)
                .monospacedDigit()
                .fixedSize()
                .accessibilityLabel(l("原图尺寸", "Image size", "元画像のサイズ"))
                .accessibilityValue(dimensions)
                .accessibilityIdentifier("art-image-size")
            if session.hasUserImage {
                let remove = l("移除图片", "Remove image", "画像を外す")
                Button(action: session.openSample) { Label(remove, systemImage: "xmark") }
                    .buttonStyle(HostGlassButtonStyle(shape: .circle))
                    .help(remove)
                    .accessibilityIdentifier("art-remove")
            }
        }
    }

    private var modes: some View {
        HostSegmentedControl(values: ArtPageSession.Mode.allCases, selection: $session.mode, label: l.title)
            .accessibilityLabel(l("预览模式", "Preview mode", "表示切替"))
            .accessibilityIdentifier("art-preview-mode")
    }

    private var stageHeight: CGFloat {
        let source = session.source
        let ratio = min(2.5, max(1, CGFloat(source?.width ?? 8) / CGFloat(source?.height ?? 5)))
        if wide { return min(650, max(260, size.height * 0.58)) }
        return max(136, min(size.height * (size.width < 760 ? 0.31 : 0.36), min(680, size.width - 44) / ratio))
    }

    private var status: String? {
        if session.opening != nil { return l("正在读取图片…", "Opening image…", "読み込み中…") }
        if session.source == nil { return l("选择图片", "Choose image", "画像を選択") }
        if session.exporting != nil { return l("正在导出…", "Exporting…", "書き出し中…") }
        if session.mode == .art {
            if let error = session.renderError { return l.message(error) }
            if session.preview == nil { return l("正在生成…", "Generating…", "生成中…") }
        }
        return nil
    }

    private var stage: some View {
        let title = l.title(session.mode)
        return ZStack {
            HostVisuals.ink.opacity(0.07)
            if let image = session.image {
                Image(image, scale: 1, label: Text(title))
                    .resizable()
                    .interpolation(.high)
                    .scaledToFit()
                    .accessibilityIdentifier("art-preview")
            }
            if let status {
                Text(status)
                    .font(.callout)
                    .multilineTextAlignment(.center)
                    .padding(12)
                    .background(HostVisuals.opaqueCardBackground, in: RoundedRectangle(cornerRadius: 14))
                    .padding(8)
                    .accessibilityIdentifier("art-status")
            }
        }
        .frame(height: stageHeight)
        .frame(maxWidth: .infinity)
        .clipShape(RoundedRectangle(cornerRadius: 15))
        .overlay(alignment: .topTrailing) {
            if let image = session.image {
                let expand = l("放大预览", "Enlarge preview", "拡大表示")
                Button {
                    enlarged = ArtZoomImage(image: image, title: title)
                } label: {
                    Label(expand, systemImage: "arrow.up.left.and.arrow.down.right")
                }
                .buttonStyle(HostGlassButtonStyle(shape: .circle))
                .help(expand)
                .disabled(session.opening != nil || (session.mode == .art && session.result == nil))
                .padding(7)
                .accessibilityIdentifier("art-expand")
            }
        }
    }

    private var actions: some View {
        let copy = l("复制文本", "Copy text", "文字をコピー")
        let save = l("导出", "Export", "書き出す")
        let grid = session.result.map { "\($0.columns) × \($0.rows)" } ?? "…"
        return HStack(spacing: 8) {
            Text(grid)
                .font(.system(compact ? .footnote : .callout, weight: .semibold))
                .foregroundStyle(.secondary)
                .monospacedDigit()
                .fixedSize()
                .accessibilityLabel(l("字符画尺寸", "Grid size", "文字絵のサイズ"))
                .accessibilityValue(grid)
                .accessibilityIdentifier("art-grid-size")
            Spacer(minLength: 0)
            Button {
                if let result = session.result { HostClipboard.writeText(result.text) }
            } label: {
                actionLabel(copy, icon: "doc.on.doc")
            }
            .buttonStyle(HostGlassButtonStyle(shape: .capsule, horizontalPadding: compact ? 10 : 16))
            .help(copy)
            .accessibilityIdentifier("art-copy")
            Menu {
                if let result = session.result {
                    ForEach(ArtFormat.allCases, id: \.self) { format in
                        Button(l.format(format, art: result)) { session.export(format) }
                            .accessibilityIdentifier("art-export-" + format.rawValue)
                    }
                }
            } label: {
                actionLabel(save, icon: "square.and.arrow.down")
            }
            .menuStyle(.button)
            .menuIndicator(.hidden)
            .buttonStyle(HostGlassButtonStyle(shape: .capsule, horizontalPadding: compact ? 10 : 16))
            .help(save)
            .accessibilityIdentifier("art-export")
        }
        .disabled(!session.canUseResult)
    }

    private func actionLabel(_ title: String, icon: String) -> some View {
        Group {
            if size.width < 370 {
                Text(title)
            } else {
                Label(title, systemImage: icon)
            }
        }
        .font(.system(size: compact ? 14 : 15, weight: .medium))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
}

private struct ArtZoomImage: Identifiable {
    let id = UUID()
    let image: CGImage
    let title: String
}

private struct ArtZoomView: View {
    let item: ArtZoomImage
    @Environment(\.locale) private var locale
    @Environment(\.dismiss) private var dismiss
    @State private var actualSize = false

    var body: some View {
        let l = ArtPageLabels(locale: locale)
        VStack(spacing: 14) {
            HStack(spacing: 8) {
                Text(item.title).font(.headline)
                Spacer(minLength: 0)
                Button(actualSize ? l("适应窗口", "Fit", "全体表示") : l("实际大小", "Actual size", "実寸")) {
                    actualSize.toggle()
                }
                .buttonStyle(HostGlassButtonStyle(shape: .capsule))
                .accessibilityIdentifier("art-zoom-toggle")
                Button { dismiss() } label: {
                    Label(l("关闭", "Close", "閉じる"), systemImage: "xmark")
                }
                .buttonStyle(HostGlassButtonStyle(shape: .circle))
                .keyboardShortcut(.cancelAction)
                .accessibilityIdentifier("art-zoom-close")
            }
            GeometryReader { space in
                let image = Image(item.image, scale: 1, label: Text(item.title))
                if actualSize {
                    ScrollView([.vertical, .horizontal]) {
                        image.frame(minWidth: space.size.width, minHeight: space.size.height)
                    }
                } else {
                    image.resizable().interpolation(.high).scaledToFit()
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .background(HostVisuals.ink.opacity(0.06))
            .clipShape(RoundedRectangle(cornerRadius: 14))
        }
        .padding(16)
        .foregroundStyle(HostVisuals.ink)
        #if os(macOS)
        .frame(minWidth: 320, idealWidth: 940, minHeight: 280, idealHeight: 680)
        #endif
    }
}
