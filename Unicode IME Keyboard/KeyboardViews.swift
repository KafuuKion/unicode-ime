import SwiftUI
import UIKit
import UnicodeCore

struct KeyboardRootView: View {
    @ObservedObject var state: KeyboardState
    @AppStorage(SharedKeyboardDefaults.appearance, store: SharedKeyboardDefaults.store) private var appearance = "snowMiku"
    @AppStorage(SharedKeyboardDefaults.theme, store: SharedKeyboardDefaults.store) private var theme = "system"
    @AppStorage("host.appLanguage", store: SharedKeyboardDefaults.store) private var language = "system"
    @AppStorage(SharedKeyboardDefaults.blurRadius, store: SharedKeyboardDefaults.store) private var blurRadius = 14.0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var systemColorScheme

    private var preferredScheme: ColorScheme? { theme == "dark" ? .dark : theme == "light" ? .light : nil }

    var body: some View {
        GeometryReader { proxy in
            let geometry = KeyboardGeometry.resolve(
                size: proxy.size,
                idiom: UIDevice.current.userInterfaceIdiom
            )

            VStack(spacing: 0) {
                if state.isBrowsingKaomoji {
                    KeyboardKaomojiPanel(state: state)
                        .transition(.opacity)
                } else {
                    KeyboardToolbar(state: state, height: geometry.toolbarHeight)
                    if state.isUtilityExpanded {
                        UtilityPanel(state: state)
                            .transition(.move(edge: .top).combined(with: .opacity))
                    } else {
                        UtilityHandle(state: state)
                        KeyGrid(state: state, geometry: geometry)
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(KeyboardAmbientBackground())
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.2), value: state.isUtilityExpanded)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.14), value: state.isBrowsingKaomoji)
            .alert(item: $state.fieldConfirmation) { confirmation in
                Alert(
                    title: Text("Replace Exposed Field Text?"),
                    message: Text(verbatim: KeyboardText.format("Exposed text:\n\n%@\n\nResult:\n\n%@\n\n%@", confirmation.plan.sourceText, confirmation.output, KeyboardText.string(state.hostContextLimitation))),
                    primaryButton: .destructive(Text("Replace")) {
                        state.confirmFieldReplacement()
                    },
                    secondaryButton: .cancel {
                        state.cancelFieldReplacement()
                    }
                )
            }
            .overlay(alignment: .top) {
                if let notice = state.notice {
                    NoticeBanner(text: notice) {
                        state.notice = nil
                    }
                    .padding(.top, geometry.toolbarHeight + 4)
                    .transition(.move(edge: .top).combined(with: .opacity))
                }
            }
        }
        .keyboardInk()
        .environment(\.colorScheme, preferredScheme ?? systemColorScheme)
        .environment(\.keyboardAppearance, appearance)
        .environment(\.keyboardBlurRadius, blurRadius)
        .environment(\.locale, language == "system" ? Locale.current : Locale(identifier: language))
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.36), value: appearance)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.36), value: theme)
    }
}

private struct KeyboardToolbar: View {
    @ObservedObject var state: KeyboardState
    let height: CGFloat

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 4) {
                Button(action: state.openKaomoji) {
                    Text(verbatim: "|ω･)")
                        .font(.system(size: 15, weight: .semibold, design: .rounded))
                        .frame(width: 48, height: 44)
                        .keyboardGlass(cornerRadius: 22)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Kaomoji")
                toolbarButton("Cut", systemImage: "scissors", enabled: state.hasSelection, action: state.cut)
                toolbarButton("Copy", systemImage: "doc.on.doc", enabled: state.hasSelection, action: state.copy)
                toolbarButton("Paste", systemImage: "doc.on.clipboard", action: state.paste)

                Divider()
                    .frame(height: 28)
                    .padding(.horizontal, 3)
                    .accessibilityHidden(true)

                toolbarButton("Apply", systemImage: "wand.and.stars", action: state.applyActiveOperation)
                toolbarButton(KeyboardText.format("Current Tool (%@)", state.activeOperation.localizedTitle), systemImage: "slider.horizontal.3") {
                    state.isUtilityExpanded = true
                }
                toolbarButton(KeyboardText.format("Target (%@)", KeyboardText.string(state.targetLabel.rawValue)), systemImage: "scope") {
                    state.showTargetHelp()
                }
                toolbarButton("Favorites", systemImage: "star") {
                    state.selectedPanel = .textStyles
                    state.isUtilityExpanded = true
                }
                toolbarButton(
                    "Repeat",
                    systemImage: "repeat",
                    enabled: state.lastSuccessfulOperation != nil,
                    action: state.repeatLastOperation
                )
            }
            .padding(.horizontal, 6)
        }
        .frame(height: height)
        .keyboardGlass(cornerRadius: 0)
        .defaultScrollAnchor(.leading)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Keyboard toolbar")
    }

    private func toolbarButton(
        _ title: String,
        systemImage: String,
        enabled: Bool = true,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            Label(LocalizedStringKey(title), systemImage: systemImage)
                .font(.caption)
                .lineLimit(1)
                .padding(.horizontal, 9)
                .frame(minHeight: 44)
                .keyboardGlass(cornerRadius: 22)
        }
        .buttonStyle(.plain)
        .foregroundStyle(.primary)
        .opacity(enabled ? 1 : 0.45)
        .disabled(!enabled)
        .accessibilityLabel(KeyboardText.string(title))
        .accessibilityHint(toolbarHint(for: title))
    }

    private func toolbarHint(for title: String) -> String {
        let key: String
        switch title {
        case "Cut": key = "Copies and removes the exposed selected text"
        case "Copy": key = "Copies the exposed selected text"
        case "Paste": key = "Reads and inserts clipboard text only when activated"
        case "Apply": key = "Applies the current tool to Selection, Sentence, or confirmed Field text"
        case "Favorites": key = "Opens favorite text styles"
        case "Repeat": key = "Reapplies the last successful operation to a newly resolved target"
        default: return KeyboardText.format("Opens %@", title)
        }
        return KeyboardText.string(key)
    }
}

private struct UtilityHandle: View {
    @ObservedObject var state: KeyboardState

    var body: some View {
        HStack(spacing: 6) {
            Capsule()
                .fill(.secondary)
                .frame(width: 34, height: 4)
            Text(verbatim: state.activeOperation.localizedTitle)
                .font(.caption)
                .lineLimit(1)
            Image(systemName: "chevron.down")
                .font(.caption2.weight(.bold))
        }
        .foregroundStyle(.secondary)
        .frame(maxWidth: .infinity, minHeight: 28)
        .contentShape(Rectangle())
        .onTapGesture { state.isUtilityExpanded = true }
        .gesture(
            DragGesture(minimumDistance: 12)
                .onEnded { value in
                    if value.translation.height > abs(value.translation.width) {
                        state.isUtilityExpanded = true
                    }
                }
        )
        .accessibilityElement(children: .combine)
        .accessibilityLabel(KeyboardText.format("Current tool, %@", state.activeOperation.localizedTitle))
        .accessibilityHint("Double-tap or swipe down to open the utility panel")
        .accessibilityAddTraits(.isButton)
    }
}

private struct KeyGrid: View {
    @ObservedObject var state: KeyboardState
    let geometry: KeyboardGeometry

    var body: some View {
        VStack(spacing: geometry.rowSpacing) {
            ForEach(geometry.rows(for: state.layout, showsGlobe: state.showsGlobe)) { row in
                GeometryReader { proxy in
                    keyRow(row, availableWidth: proxy.size.width)
                }
                .frame(height: geometry.keyRowHeight)
            }
        }
        .padding(.horizontal, geometry.horizontalInset)
        .padding(.bottom, 5)
    }

    private func keyRow(_ row: KeyboardRowModel, availableWidth: CGFloat) -> some View {
        let allUnits = row.keys.reduce(0) { $0 + $1.widthUnits }
            + row.leadingUnits + row.trailingUnits
        let spaces = CGFloat(max(0, row.keys.count - 1)) * geometry.keySpacing
        let unit = max(1, (availableWidth - spaces) / allUnits)

        return HStack(spacing: geometry.keySpacing) {
            if row.leadingUnits > 0 { Spacer().frame(width: unit * row.leadingUnits) }
            ForEach(row.keys) { key in
                keyView(key)
                    .frame(width: unit * key.widthUnits, height: geometry.keyRowHeight)
            }
            if row.trailingUnits > 0 { Spacer().frame(width: unit * row.trailingUnits) }
        }
    }

    @ViewBuilder
    private func keyView(_ key: KeyboardKeyModel) -> some View {
        switch key.role {
        case .delete:
            DeleteKey(state: state, cornerRadius: geometry.cornerRadius)
        case .space:
            SpaceKey(state: state, cornerRadius: geometry.cornerRadius)
        case .return:
            ReturnKey(state: state, cornerRadius: geometry.cornerRadius)
        default:
            KeyboardKeyButton(
                label: label(for: key.role),
                accessibilityLabel: accessibilityLabel(for: key.role),
                selected: isSelected(key.role),
                special: isSpecial(key.role),
                cornerRadius: geometry.cornerRadius
            ) {
                state.handleKey(key.role)
            }
        }
    }

    private func label(for role: KeyboardKeyRole) -> KeyLabel {
        switch role {
        case .character(let character): .text(state.keyLabel(for: character))
        case .shift:
            state.shiftState == .capsLocked ? .system("capslock.fill")
                : .system(state.shiftState == .shifted ? "shift.fill" : "shift")
        case .mode(_, let label): .text(label)
        case .option: .text(state.layout == .optionShift ? "⌥⇧" : "⌥")
        case .globe: .system("globe")
        case .delete: .system("delete.left")
        case .space: .text("space")
        case .return: .text(state.returnLabel)
        }
    }

    private func accessibilityLabel(for role: KeyboardKeyRole) -> String {
        switch role {
        case .character(let character): state.keyLabel(for: character)
        case .shift: state.shiftState == .capsLocked ? "Caps Lock" : "Shift"
        case .mode(_, let label): label == "ABC" ? "Letters" : label
        case .option: state.layout == .optionShift ? "Option Shift layer" : "Option layer"
        case .globe: "Next keyboard"
        case .delete: "Delete"
        case .space: "Space"
        case .return: state.returnLabel
        }
    }

    private func isSelected(_ role: KeyboardKeyRole) -> Bool {
        switch role {
        case .shift: state.shiftState != .off || state.layout == .optionShift
        case .option: state.layout == .option || state.layout == .optionShift
        default: false
        }
    }

    private func isSpecial(_ role: KeyboardKeyRole) -> Bool {
        switch role {
        case .character, .space: false
        default: true
        }
    }
}

private enum KeyLabel {
    case text(String)
    case system(String)
}

private struct KeyboardKeyButton: View {
    let label: KeyLabel
    let accessibilityLabel: String
    var selected = false
    var special = false
    let cornerRadius: CGFloat
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Group {
                switch label {
                case .text(let text): Text(verbatim: KeyboardText.string(text))
                case .system(let name): Image(systemName: name)
                }
            }
            .font(.system(size: special ? 16 : 22, weight: .regular, design: .rounded))
            .minimumScaleFactor(0.55)
            .lineLimit(1)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .keyboardGlass(cornerRadius: cornerRadius, selected: selected, special: special)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(KeyboardText.string(accessibilityLabel))
        .accessibilityValue(KeyboardText.string(selected ? "On" : ""))
    }
}

private struct DeleteKey: View {
    @ObservedObject var state: KeyboardState
    let cornerRadius: CGFloat
    @State private var pressed = false

    var body: some View {
        KeyboardKeySurface(
            label: Image(systemName: "delete.left"),
            special: true,
            cornerRadius: cornerRadius
        )
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { _ in
                    guard !pressed else { return }
                    pressed = true
                    state.startDeleteRepeat()
                }
                .onEnded { _ in
                    pressed = false
                    state.stopDeleteRepeat()
                }
        )
        .onDisappear {
            pressed = false
            state.cancelTransientInteractions()
        }
        .accessibilityElement()
        .accessibilityLabel("Delete")
        .accessibilityHint("Touch and hold to delete repeatedly")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction {
            state.deleteOnce()
        }
    }
}

private struct SpaceKey: View {
    @ObservedObject var state: KeyboardState
    let cornerRadius: CGFloat
    @State private var pressed = false

    var body: some View {
        KeyboardKeySurface(
            label: Text(verbatim: state.pendingAccent.map { KeyboardText.format("Accent %@", $0.spacing) } ?? KeyboardText.string("space")),
            special: false,
            cornerRadius: cornerRadius
        )
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { value in
                    if !pressed {
                        pressed = true
                        state.beginSpaceGesture()
                    }
                    state.updateSpaceDrag(translation: value.translation.width)
                }
                .onEnded { _ in
                    pressed = false
                    state.endSpaceGesture()
                }
        )
        .onDisappear {
            pressed = false
            state.cancelTransientInteractions()
        }
        .accessibilityElement()
        .accessibilityLabel("Space")
        .accessibilityValue(state.pendingAccent.map { KeyboardText.format("Pending %@ accent", $0.rawValue) } ?? "")
        .accessibilityHint("Tap for space; hold about 350 milliseconds and drag horizontally to move the cursor")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction {
            state.insertSpace()
        }
    }
}

private struct ReturnKey: View {
    @ObservedObject var state: KeyboardState
    let cornerRadius: CGFloat
    @State private var pressBegan: Date?

    var body: some View {
        KeyboardKeySurface(
            label: Text(verbatim: KeyboardText.string(state.returnLabel)),
            special: true,
            cornerRadius: cornerRadius
        )
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { _ in
                    if pressBegan == nil { pressBegan = Date() }
                }
                .onEnded { _ in
                    let duration = pressBegan.map { Date().timeIntervalSince($0) } ?? 0
                    pressBegan = nil
                    state.insertReturn(longPress: duration >= 0.5)
                }
        )
        .accessibilityElement()
        .accessibilityLabel(KeyboardText.string(state.returnLabel))
        .accessibilityHint(
            KeyboardText.string(state.returnLabel == "Send"
                ? "Tap for Return; hold to insert U+2028 as a visual line-break fallback"
                : "Inserts Return")
        )
        .accessibilityAddTraits(.isButton)
        .accessibilityAction {
            state.insertReturn(longPress: false)
        }
        .accessibilityAction(named: Text("Insert U+2028 Line Separator")) {
            if state.returnLabel == "Send" {
                state.insertReturn(longPress: true)
            }
        }
    }
}

private struct KeyboardKeySurface<Label: View>: View {
    let label: Label
    let special: Bool
    let cornerRadius: CGFloat

    var body: some View {
        label
            .font(.system(size: 16, weight: .regular, design: .rounded))
            .minimumScaleFactor(0.6)
            .lineLimit(1)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .keyboardGlass(cornerRadius: cornerRadius, special: special)
    }
}

private struct UtilityPanel: View {
    @ObservedObject var state: KeyboardState
    @State private var showsFullResult = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let result = state.operationPreview
        VStack(spacing: 0) {
            UtilityHeader(state: state, showCatalog: { showsFullResult = false })
            if let result {
                HStack(alignment: .center, spacing: 8) {
                    Button {
                        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.28)) { showsFullResult.toggle() }
                    } label: {
                        Label(LocalizedStringKey(showsFullResult ? "Hide Full Result" : "Show Full Result"), systemImage: showsFullResult ? "chevron.up" : "arrow.up.left.and.arrow.down.right")
                            .labelStyle(.iconOnly)
                            .frame(width: 44, height: 44)
                    }
                    .keyboardGlass(cornerRadius: 22)
                    .accessibilityValue(KeyboardText.string(showsFullResult ? "Expanded" : "Collapsed"))
                    VStack(alignment: .leading, spacing: 2) {
                        if let error = result.errorMessage {
                            Text(verbatim: error).font(.caption2).foregroundStyle(.red).lineLimit(2)
                        }
                        if let warning = result.warningMessages.first {
                            Text(verbatim: warning).font(.caption2).foregroundStyle(.orange).lineLimit(2)
                            if result.warningMessages.count > 1 { Text("\(result.warningMessages.count) warnings").font(.caption2).foregroundStyle(.secondary) }
                        }
                        previewText(result.output.isEmpty ? "∅" : result.output)
                            .font(.caption).lineLimit(2).textSelection(.enabled)
                        if state.activeOperation == .codec(.tagEncode) {
                            Text("\(UnicodeTransformer.tagScalarCount(result.output)) invisible tag scalars").font(.caption2).foregroundStyle(.secondary)
                            Text("Tag characters are invisible in most apps.").font(.caption2).foregroundStyle(.secondary)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Button(action: state.copyResult) {
                        Label("Copy Result", systemImage: "doc.on.doc").labelStyle(.iconOnly).frame(width: 44, height: 44)
                    }
                    .keyboardGlass(cornerRadius: 22)
                    .disabled(!result.succeeded || result.output.isEmpty)
                    Button("Apply", action: state.applyActiveOperation)
                        .buttonStyle(.borderedProminent)
                        .frame(minHeight: 44)
                        .disabled(!result.succeeded)
                }
                .padding(.horizontal, 6)
                .padding(.vertical, 4)
                .keyboardGlass(cornerRadius: 18, selected: true)
                .padding(.horizontal, 8)
                .padding(.bottom, 6)
            }
            if showsFullResult, let result {
                ScrollView {
                    VStack(alignment: .leading, spacing: 8) {
                        if let error = result.errorMessage { Text(verbatim: error).foregroundStyle(.red) }
                        ForEach(Array(result.warningMessages.enumerated()), id: \.offset) { _, message in
                            Text(verbatim: message).font(.caption).foregroundStyle(.orange)
                        }
                        previewText(result.output).font(.body).textSelection(.enabled)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(12)
                }
                .keyboardGlass(cornerRadius: 14)
                .padding(.horizontal, 8)
                .accessibilityLabel("Full Result")
            } else {
                TabView(selection: $state.selectedPanel) {
                    TextStylesUtilityPage(state: state, showFullResult: showFullResult)
                        .tag(KeyboardPanel.textStyles)
                    TransformationsUtilityPage(state: state, showFullResult: showFullResult)
                        .tag(KeyboardPanel.transformations)
                    EncodeDecodeUtilityPage(state: state)
                        .tag(KeyboardPanel.encodeDecode)
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .accessibilityLabel("Utility pages")
            }
            Text(LocalizedStringKey(state.hostContextLimitation))
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(2)
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
        }
        .keyboardGlass(cornerRadius: 18)
    }

    private func showFullResult() {
        guard state.previewSourceText != nil else { return }
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.28)) { showsFullResult = true }
    }

    private func previewText(_ output: String) -> Text {
        let text = Text(verbatim: output)
        if case .transformation(.han(_, let target, _)) = state.activeOperation {
            return text.typesettingLanguage(target.keyboardTypesettingLanguage)
        }
        return text
    }
}

private struct UtilityHeader: View {
    @ObservedObject var state: KeyboardState
    let showCatalog: () -> Void

    var body: some View {
        HStack {
            ForEach(KeyboardPanel.allCases) { panel in
                Button(LocalizedStringKey(panel.title)) { state.selectedPanel = panel; showCatalog() }
                    .font(.caption.weight(state.selectedPanel == panel ? .semibold : .regular))
                    .foregroundStyle(state.selectedPanel == panel ? Color.accentColor : Color.secondary)
                    .frame(minHeight: 44)
                    .accessibilityValue(KeyboardText.string(state.selectedPanel == panel ? "Selected" : ""))
            }
            Spacer(minLength: 4)
            Button {
                state.isUtilityExpanded = false
            } label: {
                Label("Collapse", systemImage: "chevron.up")
                    .labelStyle(.iconOnly)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Collapse utility panel")
        }
        .padding(.horizontal, 8)
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 12)
                .onEnded { value in
                    if value.translation.height < -abs(value.translation.width) {
                        state.isUtilityExpanded = false
                    }
                }
        )
    }
}

private struct RestoreUtilityCard: View {
    @ObservedObject var state: KeyboardState
    let source: String?
    let showFullResult: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            Button {
                if state.isRestoring {
                    showFullResult()
                } else {
                    state.selectOperation(.restore(state.restoreSource))
                }
            } label: {
                HStack(spacing: 6) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Restore Text")
                        Text(verbatim: source.map(state.restorePreview) ?? KeyboardText.string("No input"))
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                    Spacer(minLength: 2)
                    if state.isRestoring {
                        Image(systemName: "checkmark")
                            .foregroundStyle(Color.accentColor)
                    }
                }
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(state.isRestoring ? .isSelected : [])
            if state.isRestoring {
                HStack {
                    Text("Original style")
                        .accessibilityHidden(true)
                    Spacer(minLength: 4)
                    Picker("Original style", selection: Binding(
                        get: { state.restoreSource },
                        set: { state.selectOperation(.restore($0)) }
                    )) {
                        Text("Auto-detect").tag(RestoreSource.auto)
                        Text("Remove added marks").tag(RestoreSource.marks)
                        ForEach(KeyboardCatalog.displayStyles) { style in
                            Text(LocalizedStringKey(style.title)).tag(RestoreSource.style(style))
                        }
                    }
                    .pickerStyle(.menu)
                    .labelsHidden()
                    .accessibilityLabel("Original style")
                }
                .font(.caption)
                .frame(minHeight: 44)
                .transition(.opacity)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 3)
        .keyboardGlass(cornerRadius: 14, selected: state.isRestoring)
    }
}

private struct TextStylesUtilityPage: View {
    @ObservedObject var state: KeyboardState
    let showFullResult: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.keyboardAppearance) private var appearance
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let previewSource = state.previewSourceText
        ScrollView(.vertical) {
            LazyVStack(alignment: .leading, spacing: 4, pinnedViews: [.sectionHeaders]) {
                RestoreUtilityCard(state: state, source: previewSource, showFullResult: showFullResult)
                    .padding(.horizontal, 8)
                if !state.displayedFavoriteStyles.isEmpty {
                    Section("Favorites") {
                        ForEach(state.displayedFavoriteStyles) { style in styleRow(style, source: previewSource) }
                    }
                }
                ForEach(Array(state.displayedStyleGroups.enumerated()), id: \.offset) { _, styles in
                    VStack(spacing: 0) {
                        ForEach(styles) { style in styleRow(style, source: previewSource) }
                    }
                    .keyboardGlass(cornerRadius: 14)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                }
                Section("Appearance") { KeyboardAppearanceSettings() }
                Section("Typing") {
                    Toggle("Double-space period", isOn: $state.doubleSpacePeriod)
                        .frame(minHeight: 44)
                        .padding(.horizontal, 12)
                        .accessibilityHint("Off by default and suppressed in URL, email, numeric, phone, and web-search fields")
                }
            }
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.28), value: state.isRestoring)
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.28), value: state.favoriteStyleOrder)
            .padding(.bottom, 8)
        }
    }

    private func styleRow(_ style: TextStyle, source: String?) -> some View {
        HStack(spacing: 4) {
            Button {
                state.selectOperation(.style(style))
            } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(LocalizedStringKey(style.title))
                        .font(.body)
                    if let preview = source.map({ state.stylePreview(style, source: $0) }), !preview.isEmpty {
                        Text(verbatim: preview)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                    if style == .invertedBackwards || style == .reversedBackwards {
                        Text("Utility only (reorders complete text)")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(KeyboardText.string(state.activeOperation == .style(style) ? "Current tool" : ""))

            Button {
                state.toggleFavorite(style)
            } label: {
                Image(systemName: state.favoriteStyles.contains(style) ? "star.fill" : "star")
                    .foregroundStyle(state.favoriteStyles.contains(style) ? KeyboardPalette.pink(appearance: appearance, dark: scheme == .dark) : Color.secondary)
                    .frame(width: 44, height: 44)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(KeyboardText.format(state.favoriteStyles.contains(style) ? "Remove %@ from favorites" : "Add %@ to favorites", KeyboardText.string(style.title)))
        }
        .padding(.leading, 12)
        .background(
            state.activeOperation == .style(style)
                ? Color.accentColor.opacity(0.12)
                : Color.clear
        )
    }
}

private struct TransformationsUtilityPage: View {
    @ObservedObject var state: KeyboardState
    let showFullResult: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ScrollView(.vertical) {
            LazyVStack(alignment: .leading, spacing: 6, pinnedViews: [.sectionHeaders]) {
                RestoreUtilityCard(state: state, source: state.previewSourceText, showFullResult: showFullResult)
                ForEach(state.transformationGroups) { group in
                    Section(LocalizedStringKey(group.title)) {
                        if group.title == "Dakuten/handakuten" { dakutenSettings }
                        if group.title == KeyboardTransformationCatalog.hanTitle { hanSettings }
                        if group.title == "Interleave" { interleaveSettings }
                        if group.title == "Zalgo and fixed overlays" { combiningSettings }
                        ForEach(Array(group.operations.enumerated()), id: \.offset) { _, operation in
                            operationRow(operation)
                        }
                    }
                }
            }
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.28), value: state.isRestoring)
            .padding(.horizontal, 8)
            .padding(.bottom, 8)
        }
    }

    private func operationRow(_ operation: KeyboardOperationDescriptor) -> some View {
        Button {
            state.selectOperation(operation)
        } label: {
            HStack {
                Text(verbatim: operation.localizedTitle)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if state.activeOperation == operation {
                    Image(systemName: "checkmark")
                }
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityValue(KeyboardText.string(state.activeOperation == operation ? "Current tool" : ""))
    }

    private var dakutenSettings: some View {
        VStack(spacing: 0) {
            Toggle("Letters, Kana, Han, and Numbers", isOn: $state.includesDakutenLetters)
            Toggle("Punctuation and Symbols", isOn: $state.includesDakutenPunctuation)
            Toggle("Emoji", isOn: $state.includesDakutenEmoji)
            Toggle("Whitespace", isOn: $state.includesDakutenWhitespace)
        }
        .font(.caption)
        .toggleStyle(.switch)
    }

    private var interleaveSettings: some View {
        VStack(alignment: .leading, spacing: 4) {
            Picker("Character", selection: $state.interleaveCharacter) {
                ForEach(InterleaveCharacter.allCases) { item in
                    Text(verbatim: item.displaySymbol + " " + KeyboardText.string(item.title)).tag(item)
                }
            }
            Picker("Position", selection: $state.interleavePosition) {
                ForEach(InterleavePosition.allCases) { item in
                    Text(LocalizedStringKey(item.title)).tag(item)
                }
            }
            if state.interleaveCharacter == .custom {
                TextField("Custom text (empty allowed)", text: $state.customInterleave)
                    .textFieldStyle(.roundedBorder)
                    .frame(minHeight: 44)
            }
        }
    }

    private var hanSettings: some View {
        VStack(alignment: .leading, spacing: 4) {
            Picker("Source Region", selection: $state.hanSourceRegion) {
                ForEach(HanRegion.allCases, id: \.self) { region in
                    Text(LocalizedStringKey(region.keyboardTitle)).tag(region)
                }
            }
            .pickerStyle(.menu)
            Picker("Target Region", selection: $state.hanTargetRegion) {
                ForEach(HanRegion.allCases, id: \.self) { region in
                    Text(LocalizedStringKey(region.keyboardTitle)).tag(region)
                }
            }
            .pickerStyle(.menu)
            Toggle("Convert Regional Terms", isOn: $state.hanRegionalTerms)
                .disabled(!state.supportsHanRegionalTerms)
        }
        .font(.caption)
    }

    private var combiningSettings: some View {
        VStack(alignment: .leading, spacing: 4) {
            Stepper("Zalgo marks: \(state.zalgoCount)", value: $state.zalgoCount, in: 0...15)
            Button("Regenerate Zalgo", systemImage: "arrow.clockwise") {
                state.regenerateZalgo()
            }
            .frame(minHeight: 44)
            Picker("Zalgo placement", selection: $state.zalgoPlacement) {
                ForEach(ZalgoPlacement.allCases) { item in Text(LocalizedStringKey(item.title)).tag(item) }
            }
            Toggle("Skip whitespace", isOn: $state.zalgoSkipWhitespace)
            Picker("Fixed overlay", selection: $state.combiningEffect) {
                ForEach(CombiningEffect.allCases) { item in
                    Text(verbatim: item.displaySymbol + " " + KeyboardText.string(item.title)).tag(item)
                }
            }
        }
        .font(.caption)
    }
}

private struct EncodeDecodeUtilityPage: View {
    @ObservedObject var state: KeyboardState

    var body: some View {
        ScrollView(.vertical) {
            LazyVStack(alignment: .leading, spacing: 8) {
                codecSection("Unicode Escapes") {
                    unicodeSettings
                }
                codecSection("Text Encoding Conversion") {
                    textEncodingControls
                }
                codecSection("JSON String Escaping") {
                    codecActions(state.codecSettings.jsonEncode, .jsonDecode)
                    settingsDisclosure("JSON Escape Settings") {
                        Toggle("Include Outer Double Quotes", isOn: $state.codecSettings.jsonQuoted)
                            .frame(minHeight: 44)
                    }
                }
                codecSection("Base64") {
                    Toggle("URL-safe Base64", isOn: $state.base64URLSafe)
                        .font(.caption)
                        .frame(minHeight: 44)
                    codecActions(.base64Encode(urlSafe: state.base64URLSafe), .base64Decode)
                }
                codecSection("IDN/Punycode") {
                    codecActions(.idnEncode, .idnDecode)
                }
                codecSection("English Braille") {
                    codecActions(.brailleEncode, .brailleDecode)
                }
                codecSection("Tag Characters") {
                    codecActions(.tagEncode, .tagDecode)
                    Text("Tag characters are invisible in most apps.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                codecSection("URL Percent Encoding") {
                    codecActions(.percentEncode, .percentDecode)
                }
                codecSection("Emoji Text") {
                    emojiSettings
                    codecActions(
                        .emojiEncode(carrier: state.emojiCarrier, badApple: state.badApple),
                        .emojiDecode(badApple: state.badApple)
                    )
                }
            }
            .padding(.horizontal, 8)
            .padding(.bottom, 8)
        }
    }

    private func codecSection<Content: View>(_ title: LocalizedStringKey, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.headline)
                .accessibilityAddTraits(.isHeader)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .keyboardGlass(cornerRadius: 14)
    }

    private var unicodeSettings: some View {
        VStack(alignment: .leading, spacing: 4) {
            Picker("Output format", selection: $state.escapeFormat) {
                ForEach(UnicodeEscapeFormat.allCases) { format in
                    Text(LocalizedStringKey(format.title)).tag(format)
                }
            }
            .pickerStyle(.menu)
            operationButton("Encode", .unicodeEncode(state.escapeFormat))
            Picker("Decode mode", selection: $state.escapeMode) {
                ForEach(UnicodeEscapeMode.allCases) { mode in
                    Text(LocalizedStringKey(mode.title)).tag(mode)
                }
            }
            .pickerStyle(.segmented)
            operationButton("Decode", .unicodeDecode(state.escapeMode))
            Text("Invalid or incomplete escape sequences remain visible and are reported with the decoded result.")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }

    private var textEncodingControls: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 4) {
                operationButton("Encode", state.codecSettings.textEncode)
                operationButton("Decode", state.codecSettings.textDecode)
                operationButton("Convert Bytes", state.codecSettings.byteConversion)
            }
            .font(.caption)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            settingsDisclosure("Text Encoding Settings") {
                charsetPicker("Character Encoding", selection: $state.codecSettings.charset)
                byteFormatPicker("Byte Format", selection: $state.codecSettings.byteFormat)
            }
            settingsDisclosure("Byte Conversion Settings") {
                byteFormatPicker("Input Format", selection: $state.codecSettings.sourceFormat)
                byteFormatPicker("Output format", selection: $state.codecSettings.targetFormat)
                Toggle("Convert Character Encoding", isOn: $state.codecSettings.transcode)
                    .frame(minHeight: 44)
                if state.codecSettings.transcode {
                    charsetPicker("Source Encoding", selection: $state.codecSettings.sourceCharset)
                    charsetPicker("Target Encoding", selection: $state.codecSettings.targetCharset)
                }
            }
        }
    }

    private func settingsDisclosure<Content: View>(
        _ title: LocalizedStringKey,
        @ViewBuilder content: @escaping () -> Content
    ) -> some View {
        DisclosureGroup {
            VStack(alignment: .leading, spacing: 0, content: content)
        } label: {
            Text(title).frame(minHeight: 44)
        }
        .font(.caption)
    }

    private func charsetPicker(_ title: LocalizedStringKey, selection: Binding<TextCharset>) -> some View {
        HStack {
            Text(title).accessibilityHidden(true)
            Spacer()
            Picker(title, selection: selection) {
                ForEach(TextCharset.allCases, id: \.self) { charset in
                    Text(verbatim: charset.title).tag(charset)
                }
            }
            .pickerStyle(.menu)
            .labelsHidden()
            .accessibilityLabel(Text(title))
        }
        .frame(minHeight: 44)
    }

    private func byteFormatPicker(_ title: LocalizedStringKey, selection: Binding<ByteFormat>) -> some View {
        HStack {
            Text(title).accessibilityHidden(true)
            Spacer()
            Picker(title, selection: selection) {
                ForEach(ByteFormat.allCases, id: \.self) { format in
                    Text(LocalizedStringKey(format.keyboardTitle)).tag(format)
                }
            }
            .pickerStyle(.menu)
            .labelsHidden()
            .accessibilityLabel(Text(title))
        }
        .frame(minHeight: 44)
    }

    private var emojiSettings: some View {
        VStack(alignment: .leading, spacing: 4) {
            Picker("Emoji format", selection: $state.badApple) {
                Text("Paul Butler").tag(false)
                Text("Bad Apple").tag(true)
            }
            .pickerStyle(.segmented)
            HStack {
                Text("Emoji carrier")
                Text(verbatim: state.emojiCarrier)
                Spacer()
                Button("Reset carrier", systemImage: "arrow.counterclockwise", action: state.resetEmojiCarrier)
                    .labelStyle(.iconOnly)
                    .frame(width: 44, height: 44)
                    .disabled(state.emojiCarrier == SharedKeyboardDefaults.defaultEmojiCarrier)
            }
            Button("Use Selected Emoji", action: state.useSelectionAsEmojiCarrier)
                .frame(minHeight: 44)
                .disabled(!state.hasSelection)
        }
        .font(.caption)
    }

    private func codecActions(_ encode: KeyboardCodec, _ decode: KeyboardCodec) -> some View {
        HStack {
            operationButton("Encode", encode)
            operationButton("Decode", decode)
        }
    }

    private func operationButton(_ title: LocalizedStringKey, _ codec: KeyboardCodec) -> some View {
        let operation = KeyboardOperationDescriptor.codec(codec)
        let isActive = state.activeOperation == operation
        return Button {
            state.selectOperation(operation)
        } label: {
            HStack {
                Text(title)
                if isActive { Image(systemName: "checkmark") }
            }
            .frame(maxWidth: .infinity, minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.bordered)
        .accessibilityLabel(Text(verbatim: operation.localizedTitle))
        .accessibilityAddTraits(isActive ? [.isSelected] : [])
    }
}

private struct NoticeBanner: View {
    let text: String
    let dismiss: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            Text(LocalizedStringKey(text))
                .font(.caption)
                .fixedSize(horizontal: false, vertical: true)
            Button(action: dismiss) {
                Image(systemName: "xmark.circle.fill")
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Dismiss message")
        }
        .padding(.leading, 12)
        .keyboardGlass(cornerRadius: 12)
        .shadow(radius: 4)
        .padding(.horizontal, 8)
        .accessibilityElement(children: .combine)
    }
}
