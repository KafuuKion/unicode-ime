import SwiftUI

struct ArtPageControls: View {
    @Bindable var session: ArtPageSession
    @Environment(\.locale) private var locale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @FocusState private var editing: Field?
    @State private var selection: TextSelection?

    private enum Field { case name, characters }
    private var l: ArtPageLabels { ArtPageLabels(locale: locale) }

    var body: some View {
        VStack(spacing: 10) {
            HostSegmentedControl(values: ArtPageSession.Panel.allCases, selection: $session.panel, label: l.panel)
                .accessibilityLabel(l("字符画设置", "Art settings", "文字絵の設定"))
                .accessibilityIdentifier("art-controls")
            Group {
                switch session.panel {
                case .layout: layout
                case .characters: characters
                case .tone: adjustments
                }
            }
            .transition(reduceMotion ? .identity : .opacity)
        }
        .font(.callout)
        .textFieldStyle(.roundedBorder)
        .toggleStyle(.switch)
        .padding(14)
        .hostGlassCard()
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.28), value: session.panel)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.28), value: session.settings.font == .local)
    }

    private var layout: some View {
        VStack(spacing: 8) {
            ArtNumberField(l("列数", "Columns", "列数"), value: Binding(
                get: { Double(session.settings.columns) }, set: { session.settings.columns = Int($0) }
            ), range: 1...Double(ArtEngine.maxColumns), id: "columns")
            ArtNumberField(l("行数", "Rows", "行数"), value: Binding(
                get: { Double(session.rows) }, set: { session.settings.rows = Int($0) }
            ), range: 1...Double(ArtEngine.maxRows), id: "rows")
            let ratio = l("保持原图比例", "Keep aspect ratio", "縦横比を維持")
            row(ratio) {
                Toggle(ratio, isOn: Binding(
                    get: { session.settings.rows == nil }, set: { session.settings.rows = $0 ? nil : session.rows }
                ))
                .labelsHidden()
                .accessibilityIdentifier("art-aspect")
            }
            Divider()
            let font = l("字体", "Font", "フォント")
            row(font) {
                Picker(font, selection: $session.settings.font) {
                    ForEach(ArtFont.allCases, id: \.self) { Text(l.font($0)).tag($0) }
                }
                .labelsHidden().pickerStyle(.menu)
                .accessibilityIdentifier("art-font")
                .onChange(of: session.settings.font) { _, font in
                    if font == .local { editing = .name }
                }
            }
            if session.settings.font == .local {
                TextField(l("本机已安装的字体名称", "Installed font name", "端末のフォント名"),
                          text: limited($session.settings.name, to: ArtEngine.maxFontName))
                    .focused($editing, equals: .name)
                    .artLiteralInput()
                    .accessibilityIdentifier("art-local-font")
            }
            Divider()
            row(l("色彩模式", "Color mode", "配色")) {
                HostSegmentedControl(values: [true, false], selection: $session.settings.color) {
                    $0 ? l("彩色", "Color", "カラー") : l("单色", "Mono", "単色")
                }
                .frame(maxWidth: 190)
            }
            Divider()
            row(l("背景", "Background", "背景")) {
                HostSegmentedControl(values: [ArtBackground.dark, .light], selection: Binding(
                    get: { session.settings.background },
                    set: { session.followsScheme = false; session.settings.background = $0 }
                )) {
                    $0 == .dark ? l("黑底", "Black", "黒") : l("白底", "White", "白")
                }
                .frame(maxWidth: 190)
            }
            Divider()
            let invert = l("反转明暗", "Invert brightness", "明暗を反転")
            row(invert) {
                Toggle(invert, isOn: $session.settings.invert)
                    .labelsHidden()
                    .accessibilityIdentifier("art-invert")
            }
        }
    }

    private func row<Control: View>(_ title: String, @ViewBuilder control: () -> Control) -> some View {
        HStack(spacing: 4) {
            Text(title).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            control()
        }
        .frame(minHeight: 36)
    }

    private var preset: Binding<ArtPreset> {
        Binding(get: { session.preset }, set: { newValue in
            selection = nil
            session.selectPreset(newValue)
            if newValue == .custom {
                let text = session.settings.characters
                editing = .characters
                selection = TextSelection(range: text.startIndex..<text.endIndex)
            }
        })
    }

    private var pool: Binding<String> {
        limited(Binding(get: { session.settings.characters }, set: { value in
            session.preset = .custom
            session.customCharacters = value
            session.settings.characters = value
        }))
    }

    private var characters: some View {
        VStack(alignment: .leading, spacing: 10) {
            let setTitle = l("预设", "Character set", "プリセット")
            row(setTitle) {
                Picker(setTitle, selection: preset) {
                    ForEach(ArtPreset.allCases, id: \.self) { Text(l.preset($0)).tag($0) }
                }
                .labelsHidden().pickerStyle(.menu)
                .accessibilityIdentifier("art-preset")
            }
            Divider()
            let label = l("允许使用的字符", "Allowed characters", "使用する文字")
            Text(label)
            TextField(label, text: pool, selection: $selection,
                      prompt: Text(l("输入任意字符，可包含空格", "Type any characters, including spaces", "スペースを含む任意の文字")),
                      axis: .vertical)
                .lineLimit(2...5)
                .focused($editing, equals: .characters)
                .artLiteralInput()
                .accessibilityIdentifier("art-characters")
            Divider()
            characterField(l("额外加入", "Add characters", "追加する文字"), $session.settings.extra, id: "extra")
            characterField(l("排除字符", "Exclude characters", "除外する文字"), $session.settings.exclude, id: "exclude")
            Divider()
            alphabet
        }
    }

    private func characterField(_ name: String, _ binding: Binding<String>, id: String) -> some View {
        row(name) {
            TextField(name, text: limited(binding), prompt: Text(l("选填", "Optional", "任意")))
                .artLiteralInput()
                .frame(maxWidth: 190)
                .accessibilityIdentifier("art-" + id)
        }
    }

    private var alphabet: some View {
        let v = session.settings
        let glyphs = ArtEngine.characterSet(v.characters, v.extra, v.exclude)
        let count = glyphs.count
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(l("实际使用的字符集", "Active characters", "有効な文字セット"))
                Spacer()
                Text(l("\(count)个字符", "\(count) characters", "\(count)文字"))
                    .foregroundStyle(HostVisuals.brandAccent)
                    .monospacedDigit()
            }
            ScrollView {
                Text(verbatim: glyphs.map { $0 == " " ? "␣" : $0 }.joined())
                    .font(.system(.body, design: .monospaced))
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityIdentifier("art-effective-characters")
            }
            .frame(height: 84)
            .padding(10)
            .background(HostVisuals.ink.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
            Text(l("␣表示空格。同一字符同时加入和排除时，优先排除。",
                   "␣ represents a space. Exclusions take priority.",
                   "␣はスペースです。追加と除外が重なる場合は除外を優先します。"))
                .font(.footnote)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var adjustments: some View {
        VStack(spacing: 10) {
            ArtNumberField(l("曝光", "Exposure", "露出"), value: $session.settings.exposure,
                           range: -2...2, step: 0.1, id: "exposure")
            ArtNumberField(l("对比度", "Contrast", "コントラスト"), value: $session.settings.contrast,
                           range: -100...100, id: "contrast")
            ArtNumberField(l("Gamma", "Gamma", "ガンマ"), value: $session.settings.gamma,
                           range: 0.3...3, step: 0.05, id: "gamma")
            ArtNumberField(l("高光", "Highlights", "ハイライト"), value: $session.settings.highlights,
                           range: -100...100, id: "highlights")
            ArtNumberField(l("阴影", "Shadows", "シャドウ"), value: $session.settings.shadows,
                           range: -100...100, id: "shadows")
            ArtNumberField(l("边缘增强", "Edge emphasis", "輪郭強調"), value: $session.settings.edges,
                           range: 0...100, id: "edges")
            Button {
                session.settings.resetTone()
                session.mode = .art
            } label: {
                Text(l("重置图像调整", "Reset adjustments", "画像調整をリセット"))
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HostGlassButtonStyle(shape: .capsule))
            .accessibilityIdentifier("art-reset-adjustments")
        }
    }

    // Match the web input limits in UTF-16 while preserving whole user-perceived characters.
    private func limited(_ binding: Binding<String>, to limit: Int = ArtEngine.maxCharacters) -> Binding<String> {
        Binding(get: { binding.wrappedValue }, set: { input in
            var remaining = limit
            let allowed = input.prefix { glyph in
                remaining -= glyph.utf16.count
                return remaining >= 0
            }
            binding.wrappedValue = String(allowed)
        })
    }
}

private extension View {
    func artLiteralInput() -> some View {
        self
            .font(.system(.body, design: .monospaced))
            .autocorrectionDisabled()
            #if os(iOS)
            .textInputAutocapitalization(.never)
            #endif
    }
}

private struct ArtNumberField: View {
    let title: String
    @Binding var value: Double
    let range: ClosedRange<Double>
    let step: Double
    let id: String
    @State private var draft: String?
    @FocusState private var editing: Bool

    init(_ title: String, value: Binding<Double>, range: ClosedRange<Double>, step: Double = 1, id: String) {
        self.title = title
        self._value = value
        self.range = range
        self.step = step
        self.id = id
    }

    private func number(_ text: String) -> Double? {
        let raw = text.replacingOccurrences(of: ",", with: ".").replacingOccurrences(of: "−", with: "-")
        guard let parsed = Double(raw), parsed.isFinite else { return nil }
        return parsed
    }

    private func snap(_ input: Double) -> Double {
        let clamped = min(range.upperBound, max(range.lowerBound, input))
        return ((clamped / step).rounded() * step * 100).rounded() / 100
    }

    private func commit() {
        if let draft, let parsed = number(draft) { value = snap(parsed) }
        draft = nil
    }

    private var input: Binding<String> {
        Binding(get: {
            draft ?? value.formatted(.number.grouping(.never).precision(.fractionLength(0...2)))
        }, set: { raw in
            draft = raw
            if let parsed = number(raw), snap(parsed) == parsed { value = parsed }
        })
    }

    var body: some View {
        HStack(spacing: 8) {
            Text(title)
                .frame(width: 86, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
            Slider(value: Binding(get: { value }, set: {
                draft = nil
                editing = false
                value = snap($0)
            }), in: range) { Text(title) }
                .labelsHidden()
                .accessibilityIdentifier("art-" + id + "-slider")
            TextField(title, text: input)
                .multilineTextAlignment(.center)
                .monospacedDigit()
                .frame(width: 64)
                .focused($editing)
                .onSubmit { commit() }
                .onChange(of: editing) { _, focused in if !focused { commit() } }
                .onChange(of: value) { _, new in
                    if let draft, number(draft) != new { self.draft = nil }
                }
                #if os(iOS)
                .keyboardType(range.lowerBound < 0 ? .numbersAndPunctuation : step == 1 ? .numberPad : .decimalPad)
                #endif
                .accessibilityIdentifier("art-" + id)
        }
        .frame(minHeight: 40)
    }
}
