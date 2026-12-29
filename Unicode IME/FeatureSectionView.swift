import SwiftUI
import UnicodeCore

private enum EditorTarget {
    case wholeInput
    case selection(Range<String.Index>)
    case unavailable

    var resultScope: String {
        switch self {
        case .wholeInput: HostLocalization.string("Entire Input")
        case .selection: HostLocalization.string("Selection")
        case .unavailable: HostLocalization.string("Multiple Selections")
        }
    }
}

private func resolvedEditorTarget(for selection: TextSelection?, in text: String) -> EditorTarget {
    guard let selection else { return .wholeInput }

    func validated(_ range: Range<String.Index>) -> Range<String.Index>? {
        guard
            let lowerBound = String.Index(range.lowerBound, within: text),
            let upperBound = String.Index(range.upperBound, within: text),
            lowerBound <= upperBound
        else {
            return nil
        }
        return lowerBound..<upperBound
    }

    switch selection.indices {
    case .selection(let range):
        guard !range.isEmpty else { return .wholeInput }
        guard let range = validated(range) else { return .unavailable }
        return .selection(range)
    case .multiSelection(let ranges):
        let nonemptyRanges = ranges.ranges.filter { !$0.isEmpty }
        guard !nonemptyRanges.isEmpty else { return .wholeInput }
        guard nonemptyRanges.count == 1,
              let sourceRange = nonemptyRanges.first,
              let range = validated(sourceRange)
        else {
            return .unavailable
        }
        return .selection(range)
    @unknown default:
        return .unavailable
    }
}

private enum TransformationOperation: String, CaseIterable, Identifiable {
    case fractionSuperSubscript
    case fractionPlainSlash
    case fractionNumerator
    case fractionDenominator
    case fractionVulgar
    case interleave
    case zalgo
    case fixedOverlay
    case dakuten
    case handakuten
    case halfwidthKatakana
    case fullwidth
    case hiragana
    case katakana
    case han

    var id: Self { self }

    var title: String {
        switch self {
        case .fractionSuperSubscript: FractionStyle.superSubscript.hostLocalizedTitle
        case .fractionPlainSlash: FractionStyle.plainSlash.hostLocalizedTitle
        case .fractionNumerator: FractionStyle.numerator.hostLocalizedTitle
        case .fractionDenominator: FractionStyle.denominator.hostLocalizedTitle
        case .fractionVulgar: FractionStyle.vulgar.hostLocalizedTitle
        case .interleave: HostLocalization.string("Interleave")
        case .zalgo: HostLocalization.string("Zalgo")
        case .fixedOverlay: HostLocalization.string("Fixed Overlay")
        case .dakuten: HostLocalization.string("Dakuten")
        case .handakuten: HostLocalization.string("Handakuten")
        case .halfwidthKatakana: HostLocalization.string("Halfwidth")
        case .fullwidth: HostLocalization.string("Fullwidth")
        case .hiragana: HostLocalization.string("Hiragana")
        case .katakana: HostLocalization.string("Katakana")
        case .han: HostLocalization.string("Han Character Conversion")
        }
    }

    var detail: String {
        switch self {
        case .fractionSuperSubscript: HostLocalization.string("Superscript numerator, fraction slash, subscript denominator")
        case .fractionPlainSlash: HostLocalization.string("One space on each side of an ASCII slash")
        case .fractionNumerator: HostLocalization.string("Superscript numerator component")
        case .fractionDenominator: HostLocalization.string("Subscript denominator component")
        case .fractionVulgar: HostLocalization.string("One precomposed character when Unicode defines it")
        case .interleave: HostLocalization.string("Insert, replace, or remove whitespace and dash characters")
        case .zalgo: HostLocalization.string("Random combining marks with configurable count and placement")
        case .fixedOverlay: HostLocalization.string("Apply one cataloged combining overlay to every grapheme")
        case .dakuten: HostLocalization.string("Append a combining voiced sound mark to selected categories")
        case .handakuten: HostLocalization.string("Append a combining semi-voiced sound mark to selected categories")
        case .halfwidthKatakana: HostLocalization.string("Convert letters, numbers, punctuation and Katakana to halfwidth")
        case .fullwidth: HostLocalization.string("Convert supported halfwidth characters to fullwidth")
        case .hiragana: HostLocalization.string("Convert Katakana to Hiragana")
        case .katakana: HostLocalization.string("Convert Hiragana to Katakana")
        case .han: HostLocalization.string("Convert Han characters between Chinese, Japanese, and Korean forms")
        }
    }

    var symbolName: String {
        switch self {
        case .fractionSuperSubscript: "textformat.superscript"
        case .fractionPlainSlash: "divide"
        case .fractionNumerator: "arrow.up"
        case .fractionDenominator: "arrow.down"
        case .fractionVulgar: "number"
        case .interleave: "arrow.left.and.right"
        case .zalgo: "sparkles"
        case .fixedOverlay: "square.on.circle"
        case .dakuten: "character.ja"
        case .handakuten: "circle.dotted"
        case .halfwidthKatakana: "rectangle.compress.vertical"
        case .fullwidth: "rectangle.expand.vertical"
        case .hiragana: "character.ja"
        case .katakana: "character.ja"
        case .han: "character"
        }
    }

    var actionName: String {
        switch self {
        case .fractionSuperSubscript,
             .fractionPlainSlash,
             .fractionNumerator,
             .fractionDenominator,
             .fractionVulgar:
            HostLocalization.string("Format Fraction")
        case .interleave: HostLocalization.string("Interleave Text")
        case .zalgo: HostLocalization.string("Apply Zalgo")
        case .fixedOverlay: HostLocalization.string("Apply Combining Overlay")
        case .dakuten: HostLocalization.string("Apply Dakuten")
        case .handakuten: HostLocalization.string("Apply Handakuten")
        case .halfwidthKatakana: HostLocalization.string("Convert to Halfwidth")
        case .fullwidth: HostLocalization.string("Convert to Fullwidth")
        case .hiragana: HostLocalization.string("Convert to Hiragana")
        case .katakana: HostLocalization.string("Convert to Katakana")
        case .han: HostLocalization.string("Convert Han Characters")
        }
    }

    var fractionStyle: FractionStyle? {
        switch self {
        case .fractionSuperSubscript: .superSubscript
        case .fractionPlainSlash: .plainSlash
        case .fractionNumerator: .numerator
        case .fractionDenominator: .denominator
        case .fractionVulgar: .vulgar
        case .interleave,
             .zalgo,
             .fixedOverlay,
             .dakuten,
             .handakuten,
             .halfwidthKatakana, .fullwidth, .hiragana, .katakana, .han:
            nil
        }
    }
}

private enum CodecModule: String, CaseIterable, Identifiable {
    case unicodeEscapes
    case textEncoding
    case jsonString
    case base64
    case idn
    case braille
    case tagCharacters
    case urlPercentEncoding
    case emoji

    var id: Self { self }

    var title: String {
        switch self {
        case .unicodeEscapes: HostLocalization.string("Unicode Escapes")
        case .textEncoding: HostLocalization.string("Text Encoding Conversion")
        case .jsonString: HostLocalization.string("JSON String Escaping")
        case .base64: "Base64"
        case .idn: "IDN/Punycode"
        case .braille: HostLocalization.string("English Braille")
        case .tagCharacters: HostLocalization.string("Tag Characters")
        case .urlPercentEncoding: HostLocalization.string("URL Percent Encoding")
        case .emoji: HostLocalization.string("Emoji Text")
        }
    }

    func operationTitle(_ direction: CodecDirection) -> String {
        HostLocalization.format("%@ (%@)", title, direction.title)
    }

    var directions: [CodecDirection] {
        self == .textEncoding ? CodecDirection.allCases : [.encode, .decode]
    }
}

private enum CodecDirection: CaseIterable {
    case encode
    case decode
    case convertBytes

    var title: String {
        switch self {
        case .encode: HostLocalization.string("Encode")
        case .decode: HostLocalization.string("Decode")
        case .convertBytes: HostLocalization.string("Convert Bytes")
        }
    }
}

/// All three text tools share a single input, scroll view and result pane.
/// Only the section-specific cards are replaced during an editor-to-editor transition.
struct FeatureSectionView: View {
    let section: FeatureSection
    @ObservedObject var draft: DraftModel
    @Binding var textSelection: TextSelection?
    var focusedEditor: FocusState<FeatureSection?>.Binding
    let importTextFile: () -> Void
    let catalogOpacity: Double
    let restoreOpacity: Double

    @State private var resultExpanded = false
    @State private var scrollToBottomRequest = 0
    @State private var restoreSections = Set<FeatureSection>()
    @State private var artSession = ArtPageSession()
    @State private var facesSession = KaomojiSession()
    @Environment(\.hostViewportSize) private var viewport
    @Namespace private var resultGeometry
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var selectedOperation: TransformationOperation = .dakuten
    @AppStorage("keyboard.interleave.character", store: SharedHostSettings.store)
    private var interleaveCharacter: InterleaveCharacter = .space
    @AppStorage("keyboard.interleave.position", store: SharedHostSettings.store)
    private var interleavePosition: InterleavePosition = .betweenAll
    @AppStorage("keyboard.interleave.custom", store: SharedHostSettings.store)
    private var customInterleave = ""
    @AppStorage("keyboard.zalgo.count", store: SharedHostSettings.store)
    private var zalgoCount = 3
    @AppStorage("keyboard.zalgo.placement", store: SharedHostSettings.store)
    private var zalgoPlacement: ZalgoPlacement = .both
    @AppStorage("keyboard.zalgo.skipWhitespace", store: SharedHostSettings.store)
    private var zalgoSkipsWhitespace = false
    @State private var zalgoSeed = UInt64.random(in: UInt64.min...UInt64.max)
    @AppStorage("keyboard.combiningEffect", store: SharedHostSettings.store)
    private var combiningEffect: CombiningEffect = .overline

    @AppStorage("host.dakuten.lettersKanaHanNumbers", store: SharedHostSettings.store)
    private var includesDakutenLettersKanaHanNumbers = true
    @AppStorage("host.dakuten.punctuationAndSymbols", store: SharedHostSettings.store)
    private var includesDakutenPunctuationAndSymbols = true
    @AppStorage("host.dakuten.emoji", store: SharedHostSettings.store)
    private var includesDakutenEmoji = true
    @AppStorage("host.dakuten.whitespace", store: SharedHostSettings.store)
    private var includesDakutenWhitespace = false
    @AppStorage("host.han.source", store: SharedHostSettings.store)
    private var hanSource: HanRegion = .cn
    @AppStorage("host.han.target", store: SharedHostSettings.store)
    private var hanTarget: HanRegion = .tw
    @AppStorage("host.han.regionalTerms", store: SharedHostSettings.store)
    private var convertsRegionalTerms = false

    @State private var selectedModule: CodecModule = .unicodeEscapes
    @State private var selectedDirection: CodecDirection = .encode
    @State private var emojiCarrierDraft: String?
    @AppStorage("host.selectedUnicodeEscapeFormat", store: SharedHostSettings.store)
    private var selectedFormatRawValue = UnicodeEscapeFormat.utf16.rawValue
    @AppStorage("host.selectedUnicodeEscapeMode", store: SharedHostSettings.store)
    private var selectedModeRawValue = UnicodeEscapeMode.common.rawValue
    @AppStorage("host.codec.base64URLSafe", store: SharedHostSettings.store)
    private var base64URLSafe = false
    @AppStorage("host.codec.emojiCarrier", store: SharedHostSettings.store)
    private var emojiCarrier = "🍎"
    @AppStorage("host.codec.badApple", store: SharedHostSettings.store)
    private var badApple = false
    @AppStorage("host.codec.charset", store: SharedHostSettings.store)
    private var charset = TextCharset.utf8
    @AppStorage("host.codec.byteFormat", store: SharedHostSettings.store)
    private var byteFormat = ByteFormat.hex
    @AppStorage("host.codec.sourceFormat", store: SharedHostSettings.store)
    private var sourceFormat = ByteFormat.hex
    @AppStorage("host.codec.targetFormat", store: SharedHostSettings.store)
    private var targetFormat = ByteFormat.binary
    @AppStorage("host.codec.transcode", store: SharedHostSettings.store)
    private var transcode = false
    @AppStorage("host.codec.sourceCharset", store: SharedHostSettings.store)
    private var sourceCharset = TextCharset.utf8
    @AppStorage("host.codec.targetCharset", store: SharedHostSettings.store)
    private var targetCharset = TextCharset.gbk
    @AppStorage("host.codec.jsonQuoted", store: SharedHostSettings.store)
    private var jsonQuoted = true

    @State private var stylePreviews = NativeStylePreviews()
    @AppStorage("host.selectedTextStyle", store: SharedHostSettings.store)
    private var selectedStyleRawValue = TextStyle.sans.rawValue
    @AppStorage("host.favoriteTextStyles", store: SharedHostSettings.store)
    private var favoriteStyleRawValues = ""

    private struct ToolResult {
        var output = ""
        var issues: [UnicodeConversionError] = []
        var errorDescription: String?

        var canUseOutput: Bool { !output.isEmpty && errorDescription == nil }
    }

    private var editorTarget: EditorTarget {
        resolvedEditorTarget(for: textSelection, in: draft.text)
    }

    private var targetText: String? {
        return switch editorTarget {
        case .wholeInput:
            draft.text
        case .selection(let range):
            String(draft.text[range])
        case .unavailable:
            nil
        }
    }

    private var restoring: Bool { restoreSections.contains(section) }

    private var cardMotion: Animation? {
        reduceMotion ? nil : .easeInOut(duration: 0.28)
    }

    var body: some View {
        Group {
            switch section {
            case .kaomoji:
                KaomojiPage(session: facesSession)
                    .scrollEdgeEffectHidden(for: .top)
            case .art:
                ArtPage(session: artSession)
            default:
                editor
            }
        }
        .navigationTitle(section.title)
        #if os(macOS)
        .toolbar(removing: viewport.width < 540 && section.isEditor ? .title : nil)
        #endif
        #if os(iOS)
        .navigationBarTitleDisplayMode(.inline)
        #endif
        .onChange(of: section) { _, _ in resultExpanded = false }
        .toolbar {
            if section.isEditor {
                ToolbarItem(placement: .navigation) {
                    Button {
                        scrollToBottomRequest += 1
                    } label: {
                        Label("Scroll to Bottom", systemImage: "arrow.down.to.line")
                    }
                    .buttonStyle(HostGlassButtonStyle(shape: .circle))
                    .accessibilityIdentifier("scroll-to-bottom")
                }

                ToolbarItemGroup(placement: .primaryAction) {
                    Button {
                        textSelection = nil
                        draft.undoManager.undo()
                    } label: {
                        Label("Undo", systemImage: "arrow.uturn.backward")
                    }
                    .disabled(!draft.undoManager.canUndo)
                    .buttonStyle(HostGlassButtonStyle(shape: .circle))
                    .accessibilityIdentifier("undo")

                    Button {
                        textSelection = nil
                        draft.undoManager.redo()
                    } label: {
                        Label("Redo", systemImage: "arrow.uturn.forward")
                    }
                    .disabled(!draft.undoManager.canRedo)
                    .buttonStyle(HostGlassButtonStyle(shape: .circle))
                    .accessibilityIdentifier("redo")

                }
            }
        }
    }

    private var editor: some View {
        let current = currentResult
        let title = operationTitle
        let ids = resultIdentifiers
        return catalog
            .safeAreaInset(edge: .bottom, spacing: 0) {
                FloatingResultPane(operation: title, scope: editorTarget.resultScope) {
                    details(current)
                } actions: {
                    resultActionRow(current, canShowFullResult: true)
                }
                .matchedGeometryEffect(id: "result-pane", in: resultGeometry, isSource: !resultExpanded)
                .opacity(resultExpanded ? 0 : 1)
                .accessibilityIdentifier(ids.pane)
            }
            .preference(key: SectionResultPreferenceKey.self, value: [
                section: SectionResult(output: current.output, canCopy: current.canUseOutput,
                                       original: recordsStyle ? targetText : nil)
            ])
            .hostResultOverlay(isPresented: $resultExpanded, namespace: resultGeometry,
                               operation: title, scope: editorTarget.resultScope, expandedIdentifier: ids.expanded) {
                details(current)
            } actions: {
                resultActionRow(current, canShowFullResult: false)
            }
            .onChange(of: supportsRegionalTerms, initial: true) { _, supported in
                if !supported { convertsRegionalTerms = false }
            }
            #if os(macOS)
            .onCopyCommand {
                guard current.canUseOutput else { return [] }
                remember(current.output)
                return [NSItemProvider(object: current.output as NSString)]
            }
            #endif
    }

    private var catalog: some View {
        ScrollViewReader { proxy in
            HostCatalog(tiesBalloonsToTitles: true, cardOpacity: catalogOpacity, header: {
                InputEditor(section: section, draft: draft, textSelection: $textSelection,
                            focusedEditor: focusedEditor, importTextFile: importTextFile)
                    .id("editor-start")
                if section.hasRestore {
                    restoreCard.opacity(restoreOpacity)
                }
            }) {
                switch section {
                case .textStyles: styleCards
                case .transformations: transformationCards
                case .encodeDecode: codecCards
                default: EmptyView()
                }
            }
            .scrollDismissesKeyboard(.never)
            .accessibilityIdentifier("catalog-\(section.rawValue)")
            .onChange(of: scrollToBottomRequest) { _, _ in
                withAnimation(reduceMotion ? nil : .easeOut(duration: 0.28)) {
                    proxy.scrollTo("native-catalog-bottom", anchor: .bottom)
                }
            }
            .onChange(of: section) { _, _ in
                proxy.scrollTo("editor-start", anchor: .top)
            }
            .animation(cardMotion, value: favoriteStyleRawValues)
            .animation(cardMotion, value: selectedOperation)
            .animation(cardMotion, value: restoreSections)
            .animation(cardMotion, value: selectedModule)
            .animation(cardMotion, value: selectedDirection)
            .animation(cardMotion, value: transcode)
            .animation(cardMotion, value: interleaveCharacter)
        }
    }

    private var restoreCard: some View {
        let preview = targetText.map { draft.restored($0, preview: true) } ?? ""
        return VStack(spacing: 0) {
            Button {
                draft.finishEditing()
                if restoring { resultExpanded = true }
                else { restoreSections.insert(section) }
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Restore Text").font(.subheadline).foregroundStyle(HostVisuals.brandAccent)
                        Text(preview.isEmpty ? HostLocalization.string("No input") : preview).lineLimit(2)
                    }
                    Spacer(minLength: 8)
                    if restoring { Image(systemName: "checkmark").foregroundStyle(HostVisuals.brandAccent) }
                }
                .padding(.horizontal, 18).padding(.vertical, 12)
                .background(HostVisuals.brandAccent.opacity(restoring ? 0.14 : 0))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("restore-text")
            .accessibilityAddTraits(restoring ? .isSelected : [])
            if restoring {
                Picker("Original style", selection: $draft.restoreSource) {
                    Text("Auto-detect").tag(RestoreSource.auto)
                    Text("Remove added marks").tag(RestoreSource.marks)
                    ForEach(TextStyle.hostDisplayOrder) { style in
                        Text(style.hostLocalizedTitle).tag(RestoreSource.style(style))
                    }
                }
                .pickerStyle(.menu)
                .frame(maxWidth: .infinity, alignment: .trailing)
                .padding(.horizontal, 18).padding(.vertical, 10)
                .accessibilityIdentifier("restore-source")
                .transition(.opacity)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .hostGlassCard()
    }
}

// MARK: - Result and actions

private extension FeatureSectionView {
    var operationTitle: String {
        if restoring { return HostLocalization.string("Restore Text") }
        switch section {
        case .textStyles: return selectedStyle.hostLocalizedTitle
        case .transformations: return selectedOperation.title
        default: return resultOperation
        }
    }

    var recordsStyle: Bool {
        !restoring && (section == .textStyles ||
            (section == .transformations && [.fixedOverlay, .zalgo, .fullwidth].contains(selectedOperation)))
    }

    private var currentResult: ToolResult {
        if restoring { return ToolResult(output: targetText.map { draft.restored($0) } ?? "") }
        switch section {
        case .textStyles: return ToolResult(output: result(for: selectedStyle))
        case .transformations: return ToolResult(output: transformationResult)
        default: return conversionResult
        }
    }

    var resultIdentifiers: (pane: String, expanded: String, text: String, actions: HostResultActionIdentifiers) {
        switch section {
        case .textStyles:
            ("text-style-result-pane", "style-result-popover", "converted-result",
             .init(copy: "copy-result", replace: "replace-input", clear: "clear-input", showFullResult: "show-text-style-result"))
        case .transformations:
            ("transformation-result-pane", "transformation-result-popover", "transformation-result",
             .init(copy: "copy-transformation-result", replace: "replace-transformation-input",
                   clear: "clear-transformation-input", showFullResult: "show-transformation-result"))
        default:
            ("codec-result-pane", "codec-result-popover", "codec-result",
             .init(copy: "copy-codec-result", replace: "replace-codec-input",
                   clear: "clear-codec-input", showFullResult: "show-codec-result"))
        }
    }

    @ViewBuilder
    private func details(_ current: ToolResult) -> some View {
        if targetText == nil {
            Label("Multiple text selections are not supported", systemImage: "selection.pin.in.out")
                .foregroundStyle(.secondary)
        } else {
            VStack(alignment: .leading, spacing: 4) {
                if current.output.isEmpty, current.errorDescription == nil, targetText?.isEmpty == false {
                    Text("Empty result").foregroundStyle(.secondary)
                }
                if section == .encodeDecode {
                    resultNotices(current, tagAlreadyAnnounced: true)
                }
                Text(current.output)
                    .typesettingLanguage(hanTarget.hostTypesettingLanguage,
                                         isEnabled: section == .transformations && selectedOperation == .han && !restoring)
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .topLeading)
                    .accessibilityLabel(section == .transformations ? Text("Transformation result") : Text("Converted result"))
                    .accessibilityIdentifier(resultIdentifiers.text)
                    .accessibilityValue(tagNotice(for: current.output) ?? current.output)
            }
        }
    }

    private func resultActionRow(_ current: ToolResult, canShowFullResult: Bool) -> some View {
        HostResultActionRow(
            canCopy: current.canUseOutput,
            canReplace: current.canUseOutput && targetText != nil,
            canClear: !draft.text.isEmpty,
            showsFullResultAction: canShowFullResult,
            canShowFullResult: canShowFullResult && current.canUseOutput && targetText != nil,
            identifiers: resultIdentifiers.actions,
            copy: { copy(current.output) },
            replace: { replace(current.output) },
            clear: {
                textSelection = nil
                draft.replaceText(with: "", actionName: HostLocalization.string("Clear Input"))
                draft.finishEditing()
                resultExpanded = false
            },
            showFullResult: { resultExpanded = true }
        )
    }

    func remember(_ output: String, styleAction: Bool = false, updated: String? = nil) {
        draft.finishEditing()
        if (styleAction || recordsStyle), let targetText {
            draft.rememberStyle(output, original: targetText, replacingIn: updated)
        }
    }

    func copy(_ output: String, styleAction: Bool = false) {
        guard !output.isEmpty else { return }
        remember(output, styleAction: styleAction)
        HostClipboard.writeText(output)
    }

    func replace(_ output: String, styleAction: Bool = false) {
        guard !output.isEmpty else { return }
        var updated = draft.text
        switch editorTarget {
        case .wholeInput: updated = output
        case .selection(let range): updated.replaceSubrange(range, with: output)
        case .unavailable: return
        }
        remember(output, styleAction: styleAction, updated: updated)
        textSelection = nil
        draft.replaceText(with: updated, actionName: HostLocalization.string("Replace Input"))
        draft.finishEditing()
        resultExpanded = false
    }
}

// MARK: - Text styles

private extension FeatureSectionView {
    @ViewBuilder var styleCards: some View {
        if !displayedFavoriteStyles.isEmpty {
            Section("Favorites") {
                VStack(spacing: 0) {
                    ForEach(displayedFavoriteStyles) { style in styleRow(for: style) }
                }
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("style-favorites")
            }
        }

        ForEach(Array(displayedStyleGroups.enumerated()), id: \.offset) { index, styles in
            Section {
                VStack(spacing: 0) {
                    ForEach(styles) { style in styleRow(for: style) }
                }
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("style-family-\(index)")
            }
        }
    }

    private static let displayStyles = TextStyle.hostDisplayOrder

    private var selectedStyle: TextStyle {
        let style = TextStyle(rawValue: selectedStyleRawValue) ?? .sans
        return Self.displayStyles.contains(style) ? style : .sans
    }

    private var orderedFavorites: [TextStyle] {
        var seen = Set<TextStyle>()
        return favoriteStyleRawValues.split(separator: ",").compactMap { value in
            guard let style = TextStyle(rawValue: String(value)), Self.displayStyles.contains(style), seen.insert(style).inserted else { return nil }
            return style
        }
    }

    private var favoriteStyles: Set<TextStyle> { Set(orderedFavorites) }
    private var displayedFavoriteStyles: [TextStyle] { orderedFavorites }
    private var displayedStyleGroups: [[TextStyle]] {
        let favorites = favoriteStyles
        return TextStyle.hostStyleGroups.map { $0.filter { !favorites.contains($0) } }.filter { !$0.isEmpty }
    }

    private func styleRow(for style: TextStyle) -> some View {
        let isSelected = !restoring && style == selectedStyle
        let preview = stylePreviews.get(targetText ?? "", style: style)
        let description = previewDescription(preview, style: style)

        return StylePreviewRow(
            style: style,
            isSelected: isSelected,
            isFavorite: favoriteStyles.contains(style),
            preview: preview,
            description: description,
            canReplace: targetText != nil,
            onSelect: {
                draft.finishEditing()
                if isSelected { resultExpanded = true }
                else {
                    restoreSections.remove(section)
                    selectedStyleRawValue = style.rawValue
                }
            },
            onToggleFavorite: {
                toggleFavorite(style)
            },
            onCopy: {
                copy(result(for: style), styleAction: true)
            },
            onReplace: {
                replace(result(for: style), styleAction: true)
            }
        )
    }

    private func toggleFavorite(_ style: TextStyle) {
        var favorites = orderedFavorites
        if let index = favorites.firstIndex(of: style) {
            favorites.remove(at: index)
        } else {
            favorites.append(style)
        }
        favoriteStyleRawValues = favorites.map(\.rawValue).joined(separator: ",")
    }

    private func result(for style: TextStyle) -> String {
        guard let targetText else { return "" }
        return UnicodeTransformer.transform(targetText, style: style)
    }

    private func previewDescription(_ preview: String, style: TextStyle) -> String {
        if targetText == nil {
            return HostLocalization.string("Multiple selections are not supported")
        }
        if preview.isEmpty {
            return HostLocalization.string("No input")
        }
        return style.isInvisibleOutput ? previewTagDescription(for: preview) : preview
    }

    private func previewTagDescription(for output: String) -> String {
        let count = output.unicodeScalars.count {
            (0xE0020...0xE007E).contains($0.value)
        }
        return HostLocalization.invisibleTagPreviewDescription(scalarCount: count)
    }
}

// MARK: - Transformations

private extension FeatureSectionView {
    @ViewBuilder var transformationCards: some View {
        Section {
            operationRow(.dakuten)
            operationRow(.handakuten)

            if !restoring, selectedOperation == .dakuten || selectedOperation == .handakuten {
                Toggle(
                    DakutenCategory.lettersKanaHanNumbers.hostLocalizedTitle,
                    isOn: $includesDakutenLettersKanaHanNumbers
                )
                .accessibilityIdentifier("dakuten-category-letters-kana-han-numbers")

                Toggle(
                    DakutenCategory.punctuationAndSymbols.hostLocalizedTitle,
                    isOn: $includesDakutenPunctuationAndSymbols
                )
                .accessibilityIdentifier("dakuten-category-punctuation-symbols")

                Toggle(
                    DakutenCategory.emoji.hostLocalizedTitle,
                    isOn: $includesDakutenEmoji
                )
                .accessibilityIdentifier("dakuten-category-emoji")

                Toggle(
                    DakutenCategory.whitespace.hostLocalizedTitle,
                    isOn: $includesDakutenWhitespace
                )
                .accessibilityIdentifier("dakuten-category-whitespace")
            }
        } header: {
            Text("Kana Combining Marks")
        } footer: {
            Text("Choose which complete grapheme categories receive the selected voicing mark.")
        }

        Section("Width and Kana") {
            operationRow(.halfwidthKatakana)
            operationRow(.fullwidth)
            operationRow(.hiragana)
            operationRow(.katakana)
        }

        Section("CJK Han Character Conversion") {
            operationRow(.han)

            if !restoring, selectedOperation == .han {
                hanRegionPicker("Source Region", selection: $hanSource)
                    .accessibilityIdentifier("han-source")
                hanRegionPicker("Target Region", selection: $hanTarget)
                    .accessibilityIdentifier("han-target")

                Toggle("Convert Regional Terms", isOn: $convertsRegionalTerms)
                    .disabled(!supportsRegionalTerms)
                    .accessibilityIdentifier("han-regional-terms")
            }
        }

        Section {
            operationRow(.interleave)

            if !restoring, selectedOperation == .interleave {
                Menu {
                    ForEach(InterleavePosition.allCases) { position in
                        Button {
                            interleavePosition = position
                        } label: {
                            HStack {
                                Text(position.hostLocalizedTitle)
                                if position == interleavePosition {
                                    Image(systemName: "checkmark")
                                }
                            }
                        }
                    }
                } label: {
                    HStack {
                        Text("Position")
                        Spacer()
                        Text(interleavePosition.hostLocalizedTitle)
                            .foregroundStyle(.secondary)
                        Image(systemName: "chevron.up.chevron.down")
                            .font(.caption)
                            .foregroundStyle(.tertiary)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("interleave-position")

                Menu {
                    ForEach(InterleaveCharacter.allCases) { character in
                        Button {
                            interleaveCharacter = character
                        } label: {
                            HStack {
                                Text("\(character.displaySymbol)  \(character.hostLocalizedTitle)")
                                if character == interleaveCharacter {
                                    Image(systemName: "checkmark")
                                }
                            }
                        }
                    }
                } label: {
                    HStack {
                        Text("Character")
                        Spacer()
                        Text("\(interleaveCharacter.displaySymbol)  \(interleaveCharacter.hostLocalizedTitle)")
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                        Image(systemName: "chevron.up.chevron.down")
                            .font(.caption)
                            .foregroundStyle(.tertiary)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("interleave-character")

                if interleaveCharacter == .custom {
                    TextField("Custom characters", text: $customInterleave)
                        .font(.body)
                        .accessibilityIdentifier("interleave-custom")
                }
            }
        } header: {
            Text("Interleave")
        } footer: {
            Text("Insert, replace, or remove the complete whitespace and dash catalog. Custom accepts multiple characters.")
        }

        Section {
            operationRow(.zalgo)

            if !restoring, selectedOperation == .zalgo {
                Stepper(
                    HostLocalization.format(
                        "Marks per side: %lld",
                        Int64(zalgoCount)
                    ),
                    value: $zalgoCount,
                    in: 0...15
                )
                    .accessibilityIdentifier("zalgo-count")

                HostSegmentedControl(values: Array(ZalgoPlacement.allCases), selection: $zalgoPlacement) { $0.hostLocalizedTitle }
                .accessibilityIdentifier("zalgo-placement")

                Toggle("Skip whitespace", isOn: $zalgoSkipsWhitespace)
                    .accessibilityIdentifier("zalgo-skip-whitespace")

                Button("Regenerate", systemImage: "arrow.clockwise") {
                    zalgoSeed = UInt64.random(in: UInt64.min...UInt64.max)
                }
                .buttonStyle(HostGlassButtonStyle(shape: .capsule))
                .accessibilityIdentifier("zalgo-regenerate")
            }

            operationRow(.fixedOverlay)

            if !restoring, selectedOperation == .fixedOverlay {
                Menu {
                    ForEach(CombiningEffect.allCases) { effect in
                        Button {
                            combiningEffect = effect
                        } label: {
                            HStack {
                                Text("\(effect.displaySymbol)  \(effect.hostLocalizedTitle)")
                                if effect == combiningEffect {
                                    Image(systemName: "checkmark")
                                }
                            }
                        }
                    }
                } label: {
                    HStack {
                        Text("Overlay")
                        Spacer()
                        Text("\(combiningEffect.displaySymbol)  \(combiningEffect.hostLocalizedTitle)")
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                        Image(systemName: "chevron.up.chevron.down")
                            .font(.caption)
                            .foregroundStyle(.tertiary)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("combining-overlay")
            }
        } header: {
            Text("Combining Effects")
        } footer: {
            Text("Zalgo remains stable until Regenerate is tapped. Fixed overlays append after each complete grapheme.")
        }

        Section {
            ForEach(Self.fractionOperations) { operation in
                operationRow(operation)
            }
        } header: {
            Text("Fractions")
        } footer: {
            Text("Enter one signed fraction such as -12/34. Values are never reduced automatically.")
        }
    }

    private var supportsRegionalTerms: Bool {
        HanConverter.supportsRegionalTerms(from: hanSource, to: hanTarget)
    }

    private static let fractionOperations: [TransformationOperation] = [
        .fractionSuperSubscript,
        .fractionPlainSlash,
        .fractionNumerator,
        .fractionDenominator,
        .fractionVulgar
    ]

    private var dakutenCategories: Set<DakutenCategory> {
        var categories: Set<DakutenCategory> = []
        if includesDakutenLettersKanaHanNumbers {
            categories.insert(.lettersKanaHanNumbers)
        }
        if includesDakutenPunctuationAndSymbols {
            categories.insert(.punctuationAndSymbols)
        }
        if includesDakutenEmoji {
            categories.insert(.emoji)
        }
        if includesDakutenWhitespace {
            categories.insert(.whitespace)
        }
        return categories
    }

    private var transformationResult: String {
        guard let targetText else { return "" }

        switch selectedOperation {
        case .fractionSuperSubscript,
             .fractionPlainSlash,
             .fractionNumerator,
             .fractionDenominator,
             .fractionVulgar:
            guard let style = selectedOperation.fractionStyle else { return targetText }
            return UnicodeTransformer.transformFraction(targetText, style: style)
        case .interleave:
            return UnicodeTransformer.interleave(
                targetText,
                character: interleaveCharacter,
                custom: customInterleave,
                position: interleavePosition
            )
        case .zalgo:
            return UnicodeTransformer.applyZalgo(
                targetText,
                count: zalgoCount,
                placement: zalgoPlacement,
                skipWhitespace: zalgoSkipsWhitespace,
                seed: zalgoSeed
            )
        case .fixedOverlay:
            return UnicodeTransformer.applyCombiningEffect(targetText, effect: combiningEffect)
        case .dakuten, .handakuten:
            let mark: KanaCombiningMark = selectedOperation == .dakuten ? .dakuten : .handakuten
            return UnicodeTransformer.applyKanaCombiningMark(targetText, mark: mark, categories: dakutenCategories)
        case .halfwidthKatakana:
            return UnicodeTransformer.toHalfwidth(targetText)
        case .fullwidth:
            return UnicodeTransformer.toFullwidth(targetText)
        case .hiragana:
            return UnicodeTransformer.toHiragana(targetText)
        case .katakana:
            return UnicodeTransformer.toKatakana(targetText)
        case .han:
            return HanConverter.convert(
                targetText,
                from: hanSource,
                to: hanTarget,
                regionalTerms: supportsRegionalTerms && convertsRegionalTerms
            )
        }
    }

    private func hanRegionPicker(_ title: LocalizedStringKey, selection: Binding<HanRegion>) -> some View {
        Picker(title, selection: selection) {
            ForEach(HanRegion.allCases, id: \.self) { region in
                Text(region.hostLocalizedTitle).tag(region)
            }
        }
        .pickerStyle(.menu)
    }

    private func operationRow(_ operation: TransformationOperation) -> some View {
        let isSelected = !restoring && operation == selectedOperation
        return Button {
            draft.finishEditing()
            if isSelected {
                resultExpanded = true
            } else {
                restoreSections.remove(section)
                selectedOperation = operation
            }
        } label: {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Image(systemName: isSelected ? "checkmark.circle.fill" : operation.symbolName)
                    .foregroundStyle(isSelected ? Color.accentColor : .secondary)
                    .frame(width: 24)

                VStack(alignment: .leading, spacing: 4) {
                    Text(operation.title)
                        .font(.headline)
                    Text(operation.detail)
                        .font(.callout)
                        .foregroundStyle(.secondary)
                }

                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
            .padding(.vertical, 4)
            .background(
                isSelected ? HostVisuals.brandAccent.opacity(0.10) : Color.clear,
                in: RoundedRectangle(cornerRadius: 10, style: .continuous)
            )
        }
        .buttonStyle(.plain)
        .accessibilityLabel(operation.title)
        .accessibilityValue(
            isSelected
                ? HostLocalization.string("Selected")
                : HostLocalization.string("Not selected")
        )
        .accessibilityHint(
            isSelected
                ? HostLocalization.string("Double tap again to open the full result")
                : HostLocalization.string("Double tap to select")
        )
        .accessibilityIdentifier("transformation-\(operation.rawValue)")
    }
}

// MARK: - Encode and decode

private extension FeatureSectionView {
    @ViewBuilder var codecCards: some View {
        ForEach(CodecModule.allCases) { module in
            Section {
                HostSegmentedControl(
                    values: module.directions,
                    selection: directionBinding(for: module),
                    accessibilityLabel: { module.operationTitle($0) }
                ) { $0.title }
                .accessibilityIdentifier("codec-\(module.rawValue)-direction")

                if selectedModule == module {
                    options(for: module)
                }
            } header: {
                Text(module.title).accessibilityAddTraits(.isHeader)
            } footer: {
                if module == .emoji, selectedModule == module {
                    Text("Some apps may remove the invisible characters that carry the hidden text.")
                }
            }
        }
    }

    private var carrierText: Binding<String> {
        Binding(
            get: { emojiCarrierDraft ?? emojiCarrier },
            set: { value in
                // Share only valid carriers with the keyboard while allowing edits in the field.
                if UnicodeTransformer.isEmojiCarrier(value) {
                    emojiCarrier = value
                    emojiCarrierDraft = nil
                } else {
                    emojiCarrierDraft = value
                }
            }
        )
    }

    private var selectedFormat: UnicodeEscapeFormat {
        UnicodeEscapeFormat(rawValue: selectedFormatRawValue) ?? .utf16
    }

    private var selectedMode: UnicodeEscapeMode {
        UnicodeEscapeMode(rawValue: selectedModeRawValue) ?? .common
    }

    private var conversionResult: ToolResult {
        guard let targetText, !targetText.isEmpty else { return ToolResult() }

        do {
            switch (selectedModule, selectedDirection) {
            case (.unicodeEscapes, .encode):
                return ToolResult(output: UnicodeTransformer.encodeUnicodeEscapes(targetText, format: selectedFormat))
            case (.unicodeEscapes, .decode):
                let result = UnicodeTransformer.decodeUnicodeEscapes(targetText, mode: selectedMode)
                return ToolResult(output: result.output, issues: result.issues)
            case (.textEncoding, .encode):
                return ToolResult(output: try UnicodeTransformer.encodeBytes(targetText, charset: charset, format: byteFormat))
            case (.textEncoding, .decode):
                return ToolResult(output: try UnicodeTransformer.decodeBytes(targetText, charset: charset, format: byteFormat))
            case (.textEncoding, .convertBytes):
                if transcode {
                    return ToolResult(output: try UnicodeTransformer.decodeBytes(
                        targetText, charset: sourceCharset, format: sourceFormat, target: targetCharset, targetFormat: targetFormat
                    ))
                }
                return ToolResult(output: try UnicodeTransformer.convertBytes(targetText, from: sourceFormat, to: targetFormat))
            case (.jsonString, .encode):
                return ToolResult(output: UnicodeTransformer.encodeJSONString(targetText, quoted: jsonQuoted))
            case (.jsonString, .decode):
                return ToolResult(output: try UnicodeTransformer.decodeJSONString(targetText))
            case (.base64, .encode):
                return ToolResult(output: UnicodeTransformer.encodeBase64(targetText, urlSafe: base64URLSafe))
            case (.base64, .decode):
                return ToolResult(output: try UnicodeTransformer.decodeBase64(targetText))
            case (.idn, .encode):
                return ToolResult(output: try UnicodeTransformer.encodeIDN(targetText))
            case (.idn, .decode):
                return ToolResult(output: try UnicodeTransformer.decodeIDN(targetText))
            case (.braille, .encode):
                return ToolResult(output: UnicodeTransformer.encodeBraille(targetText))
            case (.braille, .decode):
                return ToolResult(output: UnicodeTransformer.decodeBraille(targetText))
            case (.tagCharacters, .encode):
                return ToolResult(output: UnicodeTransformer.toTagCharacters(targetText))
            case (.tagCharacters, .decode):
                return ToolResult(output: UnicodeTransformer.fromTagCharacters(targetText))
            case (.urlPercentEncoding, .encode):
                return ToolResult(output: UnicodeTransformer.encodePercent(targetText))
            case (.urlPercentEncoding, .decode):
                return ToolResult(output: try UnicodeTransformer.decodePercent(targetText))
            case (.emoji, .encode):
                return ToolResult(output: try UnicodeTransformer.encodeEmoji(
                    targetText, carrier: carrierText.wrappedValue, badApple: badApple
                ))
            case (.emoji, .decode):
                return ToolResult(output: try UnicodeTransformer.decodeEmoji(targetText, badApple: badApple))
            case (_, .convertBytes):
                return ToolResult()
            }
        } catch {
            return ToolResult(errorDescription: HostLocalization.errorDescription(error))
        }
    }

    private var resultOperation: String {
        guard selectedModule == .textEncoding else {
            return selectedModule.operationTitle(selectedDirection)
        }
        return switch selectedDirection {
        case .encode:
            "\(charset.title) → \(byteFormat.hostShortTitle)"
        case .decode:
            "\(byteFormat.hostShortTitle) → \(charset.title)"
        case .convertBytes:
            if !transcode {
                "\(sourceFormat.hostShortTitle) → \(targetFormat.hostShortTitle)"
            } else if sourceFormat == targetFormat {
                "\(sourceCharset.title) → \(targetCharset.title)"
            } else {
                "\(sourceCharset.title) \(sourceFormat == .hex ? "HEX" : "BIN") → \(targetCharset.title) \(targetFormat == .hex ? "HEX" : "BIN")"
            }
        }
    }

    private func directionBinding(for module: CodecModule) -> Binding<CodecDirection?> {
        Binding(
            get: { selectedModule == module ? selectedDirection : nil },
            set: { direction in
                guard let direction else { return }
                draft.finishEditing()
                selectedModule = module
                selectedDirection = direction
            }
        )
    }

    @ViewBuilder
    private func options(for module: CodecModule) -> some View {
        switch (module, selectedDirection) {
        case (.unicodeEscapes, .encode):
            Picker("Output Format", selection: $selectedFormatRawValue) {
                ForEach(UnicodeEscapeFormat.allCases) { format in
                    Text(format.hostLocalizedTitle).tag(format.rawValue)
                }
            }
            .accessibilityIdentifier("unicode-escape-format")
        case (.unicodeEscapes, .decode):
            Picker("Decode Mode", selection: $selectedModeRawValue) {
                ForEach(UnicodeEscapeMode.allCases) { mode in
                    Text(mode.hostLocalizedTitle).tag(mode.rawValue)
                }
            }
            .accessibilityIdentifier("unicode-escape-mode")
        case (.textEncoding, .encode), (.textEncoding, .decode):
            charsetPicker("Character Encoding", selection: $charset)
                .accessibilityIdentifier("codec-charset")
            byteFormatPicker("Byte Format", selection: $byteFormat)
                .accessibilityIdentifier("codec-byte-format")
        case (.textEncoding, .convertBytes):
            byteFormatPicker("Input Format", selection: $sourceFormat)
                .accessibilityIdentifier("codec-source-format")
            HStack(spacing: 8) {
                byteFormatPicker("Output Format", selection: $targetFormat)
                    .accessibilityIdentifier("codec-target-format")
                Button {
                    (sourceFormat, targetFormat) = (targetFormat, sourceFormat)
                    if transcode {
                        (sourceCharset, targetCharset) = (targetCharset, sourceCharset)
                    }
                } label: {
                    Image(systemName: "arrow.left.arrow.right")
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(HostGlassButtonStyle(shape: .circle))
                .accessibilityLabel("Swap Input and Output Settings")
                .accessibilityIdentifier("codec-swap-byte-settings")
                .help("Swap Input and Output Settings")
            }
            Toggle("Convert Character Encoding", isOn: $transcode)
                .accessibilityIdentifier("codec-transcode")
            if transcode {
                charsetPicker("Source Encoding", selection: $sourceCharset)
                    .accessibilityIdentifier("codec-source-charset")
                charsetPicker("Target Encoding", selection: $targetCharset)
                    .accessibilityIdentifier("codec-target-charset")
            }
        case (.jsonString, .encode):
            Toggle("Include Outer Double Quotes", isOn: $jsonQuoted)
                .accessibilityIdentifier("codec-json-quoted")
        case (.base64, .encode):
            Toggle("URL-safe Base64", isOn: $base64URLSafe)
                .accessibilityIdentifier("base64-url-safe")
        case (.emoji, _):
            if selectedDirection == .encode {
                LabeledContent("Carrier Emoji") {
                    TextField("Carrier Emoji", text: carrierText)
                        .labelsHidden()
                        .multilineTextAlignment(.trailing)
                        .autocorrectionDisabled()
                        #if os(iOS)
                        .textInputAutocapitalization(.never)
                        #endif
                        .accessibilityLabel("Carrier Emoji")
                        .accessibilityIdentifier("emoji-carrier")
                }
            }
            Picker("Emoji Format", selection: $badApple) {
                Text("Paul Butler").tag(false)
                Text("Bad Apple").tag(true)
            }
            .pickerStyle(.menu)
            .accessibilityIdentifier("emoji-format")
        default:
            EmptyView()
        }
    }

    private func charsetPicker(_ title: LocalizedStringKey, selection: Binding<TextCharset>) -> some View {
        Picker(title, selection: selection) {
            ForEach(TextCharset.allCases, id: \.self) { charset in
                Text(charset.title).tag(charset)
            }
        }
        .pickerStyle(.menu)
    }

    private func byteFormatPicker(_ title: LocalizedStringKey, selection: Binding<ByteFormat>) -> some View {
        Picker(title, selection: selection) {
            ForEach(ByteFormat.allCases, id: \.self) { format in
                Text(format.hostLocalizedTitle).tag(format)
            }
        }
        .pickerStyle(.menu)
    }

    @ViewBuilder
    private func resultNotices(_ conversion: ToolResult, tagAlreadyAnnounced: Bool = false) -> some View {
        if let description = conversion.errorDescription {
            Label(description, systemImage: "exclamationmark.triangle.fill")
                .foregroundStyle(.red)
        }

        if let notice = tagNotice(for: conversion.output) {
            Text(notice)
                .font(.callout)
                .foregroundStyle(.secondary)
                .accessibilityHidden(tagAlreadyAnnounced)
        }

        ForEach(Array(conversion.issues.enumerated()), id: \.offset) { _, issue in
            Label(issue.hostLocalizedDescription, systemImage: "exclamationmark.triangle.fill")
                .foregroundStyle(.orange)
        }
    }

    private func tagNotice(for output: String) -> String? {
        guard section == .encodeDecode, selectedModule == .tagCharacters, selectedDirection == .encode, !output.isEmpty else { return nil }
        return HostLocalization.invisibleTagDescription(scalarCount: UnicodeTransformer.tagScalarCount(output))
    }
}

private struct StylePreviewRow: View {
    let style: TextStyle
    let isSelected: Bool
    let isFavorite: Bool
    let preview: String
    let description: String
    let canReplace: Bool
    let onSelect: () -> Void
    let onToggleFavorite: () -> Void
    let onCopy: () -> Void
    let onReplace: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Button(action: onSelect) {
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    Image(systemName: isSelected ? "checkmark.circle.fill" : "circle")
                        .foregroundStyle(isSelected ? Color.accentColor : .secondary)

                    VStack(alignment: .leading, spacing: 4) {
                        Text(style.hostLocalizedTitle)
                            .font(.headline)
                        Text(description)
                            .font(.body)
                            .foregroundStyle(preview.isEmpty ? .secondary : .primary)
                            .lineLimit(2)
                    }

                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
                .padding(.vertical, 6)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    isSelected ? HostVisuals.brandAccent.opacity(0.10) : Color.clear,
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous)
                )
            }
            .accessibilityLabel(
                HostLocalization.format("%@ style", style.hostLocalizedTitle)
            )
            .accessibilityValue(
                isSelected
                    ? HostLocalization.format("Selected. %@", description)
                    : description
            )
            .accessibilityHint(
                isSelected
                    ? HostLocalization.string("Double tap again to open the full result")
                    : HostLocalization.string("Double tap to select")
            )
            .accessibilityIdentifier("style-\(style.rawValue)")

            Button(action: onToggleFavorite) {
                Image(systemName: isFavorite ? "star.fill" : "star")
                    .foregroundStyle(isFavorite ? HostVisuals.pink : .secondary)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel(
                isFavorite
                    ? HostLocalization.format(
                        "Remove %@ from Favorites",
                        style.hostLocalizedTitle
                    )
                    : HostLocalization.format(
                        "Add %@ to Favorites",
                        style.hostLocalizedTitle
                    )
            )
            .accessibilityValue(
                isFavorite
                    ? HostLocalization.string("Favorite")
                    : HostLocalization.string("Not favorite")
            )
            .accessibilityIdentifier("favorite-style-\(style.rawValue)")
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button(action: onCopy) { Label("Copy", systemImage: "doc.on.doc") }.disabled(preview.isEmpty)
            Button(action: onReplace) { Label("Replace", systemImage: "arrow.trianglehead.2.clockwise.rotate.90") }.disabled(preview.isEmpty || !canReplace)
        }
    }
}
