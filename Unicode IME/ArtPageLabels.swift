import Foundation

struct ArtPageLabels {
    let locale: Locale

    func callAsFunction(_ zh: String, _ en: String, _ ja: String) -> String {
        switch locale.language.languageCode?.identifier {
        case "zh": zh
        case "ja": ja
        default: en
        }
    }

    func title(_ mode: ArtPageSession.Mode) -> String {
        switch mode {
        case .art: self("字符画", "Art", "文字絵")
        case .source: self("原图", "Original", "元画像")
        }
    }

    func panel(_ value: ArtPageSession.Panel) -> String {
        switch value {
        case .layout: self("排版", "Layout", "レイアウト")
        case .characters: self("字符集", "Characters", "文字セット")
        case .tone: self("图像调整", "Adjust", "画像調整")
        }
    }

    func font(_ value: ArtFont) -> String {
        switch value {
        case .mono: self("等宽字体", "Monospace", "等幅フォント")
        case .courier: "Courier New"
        case .system: self("系统无衬线体", "System sans", "システム標準")
        case .serif: self("衬线体", "Serif", "セリフ体")
        case .local: self("指定本机字体…", "Local font…", "フォント名を指定…")
        }
    }

    func preset(_ value: ArtPreset) -> String {
        switch value {
        case .simple: self("经典ASCII", "Classic ASCII", "標準ASCII")
        case .detailed: self("精细ASCII", "Detailed ASCII", "高精細ASCII")
        case .blocks: self("方块", "Blocks", "ブロック")
        case .dots: self("点阵", "Dots", "ドット")
        case .binary: self("二进制", "Binary", "二進数")
        case .kana: self("日文假名", "Kana", "カナ")
        case .custom: self("自定义", "Custom", "カスタム")
        }
    }

    func format(_ format: ArtFormat, art: ArtResult) -> String {
        let detail = switch format {
        case .txt: self("纯文本", "Plain text", "プレーンテキスト")
        case .html: self("网页", "Web page", "ウェブページ")
        case .png: "\(art.pngWidth) × \(art.pngHeight) px"
        case .svg: self("矢量图", "Vector image", "ベクター画像")
        }
        return "\(format.rawValue.uppercased())  \(detail)"
    }

    func message(_ error: ArtError) -> String {
        switch error {
        case .few:
            self("请至少保留两个不同的字符。", "Use at least two different characters.", "異なる文字を2つ以上残してください。")
        case .many:
            self("最多支持512个不同的字符。", "Use up to 512 different characters.", "異なる文字は512個までです。")
        case .flat:
            self("这些字符的墨色密度相同，请加入空格或更换字体。",
                 "All glyphs have the same density. Add a space or change the font.",
                 "文字の濃さが同じです。空白を追加するかフォントを変えてください。")
        case .tall(let rows):
            self("等比生成需要\(rows)行，超过240行。请减少列数或关闭保持原图比例。",
                 "This would need \(rows) rows. Reduce columns or turn off the aspect lock (240 rows max).",
                 "縦横比を維持すると\(rows)行になります。列数を減らすか比率の固定を解除してください（最大240行）。")
        case .invalidFont, .missingFont:
            self("请输入本机已安装的字体名称，或选择内置字体。",
                 "Enter an installed font name or select a built-in font.",
                 "端末にあるフォント名を入力するか、一覧から選んでください。")
        case .tooLarge:
            self("请选择不超过40MiB的图片。", "Choose an image up to 40 MiB.", "40MiB以下の画像を選んでください。")
        case .decode:
            self("无法读取图片，请尝试PNG、JPEG或WebP格式。", "Unable to open this image. Try a PNG, JPEG or WebP file.",
                 "画像を読み込めません。PNG、JPEG、WebPをお試しください。")
        case .render:
            self("字符画生成失败，请尝试减小尺寸。", "Could not generate the preview. Try a smaller grid.",
                 "生成できませんでした。サイズを小さくしてください。")
        case .export:
            self("导出失败，请尝试减小尺寸。", "Could not export. Try a smaller grid.",
                 "書き出せませんでした。サイズを小さくしてください。")
        }
    }
}
