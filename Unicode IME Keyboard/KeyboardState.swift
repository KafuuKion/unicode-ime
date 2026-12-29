import Combine
import Foundation
import SwiftUI
import UIKit
import UnicodeCore

@MainActor
final class KeyboardState: ObservableObject {
    struct FieldConfirmation: Identifiable, Equatable {
        let id = UUID()
        let documentIdentifier: UUID
        let context: DocumentContext
        let plan: ReplacementPlan
        let output: String
        let operation: KeyboardOperationDescriptor
    }

    @Published var layout: KeyboardLayoutMode {
        didSet { defaults.set(layout.rawValue, forKey: SharedKeyboardDefaults.layout) }
    }
    @Published var shiftState: KeyboardShiftState = .off
    @Published var isUtilityExpanded = false
    @Published private(set) var isBrowsingKaomoji = false
    @Published var hasFullAccess = false
    @Published var kaomojiFilter = KeyboardKaomojiFilter()
    private var faceBookmarks: [KeyboardKaomojiFilter: Int] = [:]
    @Published var selectedPanel: KeyboardPanel {
        didSet { defaults.set(selectedPanel.rawValue, forKey: SharedKeyboardDefaults.selectedPanel) }
    }
    @Published var selectedStyle: TextStyle {
        didSet {
            defaults.set(selectedStyle.rawValue, forKey: SharedKeyboardDefaults.selectedStyle)
            if case .style = activeOperation {
                activeOperation = .style(selectedStyle)
            }
        }
    }
    @Published private(set) var favoriteStyles: Set<TextStyle>
    @Published private(set) var favoriteStyleOrder: [TextStyle]
    @Published var activeOperation: KeyboardOperationDescriptor {
        didSet {
            if case .restore(let source) = activeOperation { restoreSource = source }
        }
    }
    private(set) var restoreSource: RestoreSource = .auto
    var isRestoring: Bool {
        if case .restore = activeOperation { return true }
        return false
    }
    @Published private(set) var lastSuccessfulOperation: KeyboardOperationDescriptor?
    @Published private(set) var targetLabel: KeyboardTargetLabel = .sentence
    @Published private(set) var hasSelection = false
    @Published private(set) var returnLabel = "Return"
    @Published private(set) var pendingAccent: DeadAccent?
    @Published var notice: String?
    @Published var fieldConfirmation: FieldConfirmation?
    @Published var showsGlobe = false
    @Published var doubleSpacePeriod: Bool {
        didSet { defaults.set(doubleSpacePeriod, forKey: SharedKeyboardDefaults.doubleSpacePeriod) }
    }

    @Published var interleaveCharacter: InterleaveCharacter {
        didSet {
            defaults.set(interleaveCharacter.rawValue, forKey: SharedKeyboardDefaults.interleaveCharacter)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var interleavePosition: InterleavePosition {
        didSet {
            defaults.set(interleavePosition.rawValue, forKey: SharedKeyboardDefaults.interleavePosition)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var customInterleave: String {
        didSet {
            defaults.set(customInterleave, forKey: SharedKeyboardDefaults.interleaveCustom)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var zalgoCount: Int {
        didSet {
            defaults.set(zalgoCount, forKey: SharedKeyboardDefaults.zalgoCount)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var zalgoPlacement: ZalgoPlacement {
        didSet {
            defaults.set(zalgoPlacement.rawValue, forKey: SharedKeyboardDefaults.zalgoPlacement)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var zalgoSkipWhitespace: Bool {
        didSet {
            defaults.set(zalgoSkipWhitespace, forKey: SharedKeyboardDefaults.zalgoSkipWhitespace)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var combiningEffect: CombiningEffect {
        didSet {
            defaults.set(combiningEffect.rawValue, forKey: SharedKeyboardDefaults.combiningEffect)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var hanSourceRegion: HanRegion {
        didSet {
            defaults.set(hanSourceRegion.rawValue, forKey: SharedKeyboardDefaults.hanSourceRegion)
            refreshHanConversionDirection()
        }
    }
    @Published var hanTargetRegion: HanRegion {
        didSet {
            defaults.set(hanTargetRegion.rawValue, forKey: SharedKeyboardDefaults.hanTargetRegion)
            refreshHanConversionDirection()
        }
    }
    @Published var hanRegionalTerms: Bool {
        didSet {
            defaults.set(hanRegionalTerms, forKey: SharedKeyboardDefaults.hanRegionalTerms)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var escapeFormat: UnicodeEscapeFormat {
        didSet {
            defaults.set(escapeFormat.rawValue, forKey: SharedKeyboardDefaults.escapeFormat)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var escapeMode: UnicodeEscapeMode {
        didSet {
            defaults.set(escapeMode.rawValue, forKey: SharedKeyboardDefaults.escapeMode)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var codecSettings: KeyboardCodecSettings {
        didSet {
            let oldValues = oldValue.storedValues
            for (key, value) in codecSettings.storedValues where oldValues[key] != value {
                defaults.set(value.base, forKey: key)
            }
            synchronizeActiveOperationParameters()
        }
    }
    @Published var base64URLSafe: Bool {
        didSet {
            defaults.set(base64URLSafe, forKey: SharedKeyboardDefaults.base64URLSafe)
            synchronizeActiveOperationParameters()
        }
    }
    @Published private(set) var emojiCarrier: String {
        didSet {
            defaults.set(emojiCarrier, forKey: SharedKeyboardDefaults.emojiCarrier)
            synchronizeActiveOperationParameters()
        }
    }
    @Published var badApple: Bool {
        didSet {
            defaults.set(badApple, forKey: SharedKeyboardDefaults.badApple)
            synchronizeActiveOperationParameters()
        }
    }

    @Published var includesDakutenLetters: Bool {
        didSet { defaults.set(includesDakutenLetters, forKey: SharedKeyboardDefaults.dakutenLetters) }
    }
    @Published var includesDakutenPunctuation: Bool {
        didSet { defaults.set(includesDakutenPunctuation, forKey: SharedKeyboardDefaults.dakutenPunctuation) }
    }
    @Published var includesDakutenEmoji: Bool {
        didSet { defaults.set(includesDakutenEmoji, forKey: SharedKeyboardDefaults.dakutenEmoji) }
    }
    @Published var includesDakutenWhitespace: Bool {
        didSet { defaults.set(includesDakutenWhitespace, forKey: SharedKeyboardDefaults.dakutenWhitespace) }
    }

    let proxy: KeyboardDocumentProxy
    var advanceToNextInputMode: () -> Void = {}

    private let stylePreviews = NativeStylePreviews()
    private let defaults: UserDefaults
    private var zalgoSeed = UInt64.random(in: UInt64.min...UInt64.max)
    private var lastShiftTap: ContinuousClock.Instant?
    private var deleteRepeatTask: Task<Void, Never>?
    private var spaceHoldTask: Task<Void, Never>?
    private var interactionDocumentIdentifier: UUID?
    private var spaceGestureActive = false
    private var spaceCursorMode = false
    private var cursorDragOffset = 0
    private let cursorCharacterThreshold: CGFloat = 16

    convenience init(proxy: KeyboardDocumentProxy) {
        self.init(proxy: proxy, defaults: SharedKeyboardDefaults.store)
    }

    init(proxy: KeyboardDocumentProxy, defaults: UserDefaults) {
        SharedKeyboardDefaults.registerDefaults(in: defaults)
        self.proxy = proxy
        self.defaults = defaults
        interactionDocumentIdentifier = proxy.documentIdentifier

        let storedLayout = KeyboardLayoutMode(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.layout) ?? ""
        ) ?? .letters
        let storedStyle = Self.loadSelectedStyle(from: defaults)
        layout = storedLayout
        selectedPanel = KeyboardPanel(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.selectedPanel) ?? ""
        ) ?? .textStyles
        selectedStyle = storedStyle
        let storedFavoriteOrder = Self.loadFavoriteOrder(from: defaults)
        favoriteStyleOrder = storedFavoriteOrder
        favoriteStyles = Set(storedFavoriteOrder)
        activeOperation = .style(storedStyle)
        doubleSpacePeriod = defaults.bool(forKey: SharedKeyboardDefaults.doubleSpacePeriod)
        interleaveCharacter = InterleaveCharacter(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.interleaveCharacter) ?? ""
        ) ?? .space
        interleavePosition = InterleavePosition(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.interleavePosition) ?? ""
        ) ?? .betweenAll
        customInterleave = defaults.string(forKey: SharedKeyboardDefaults.interleaveCustom) ?? ""
        zalgoCount = max(0, min(15, defaults.integer(forKey: SharedKeyboardDefaults.zalgoCount)))
        zalgoPlacement = ZalgoPlacement(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.zalgoPlacement) ?? ""
        ) ?? .both
        zalgoSkipWhitespace = defaults.bool(forKey: SharedKeyboardDefaults.zalgoSkipWhitespace)
        combiningEffect = CombiningEffect(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.combiningEffect) ?? ""
        ) ?? .overline
        let hanSource = HanRegion(rawValue: defaults.string(forKey: SharedKeyboardDefaults.hanSourceRegion) ?? "") ?? .cn
        let hanTarget = HanRegion(rawValue: defaults.string(forKey: SharedKeyboardDefaults.hanTargetRegion) ?? "") ?? .tw
        hanSourceRegion = hanSource
        hanTargetRegion = hanTarget
        hanRegionalTerms = defaults.bool(forKey: SharedKeyboardDefaults.hanRegionalTerms)
            && HanConverter.supportsRegionalTerms(from: hanSource, to: hanTarget)
        escapeFormat = UnicodeEscapeFormat(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.escapeFormat) ?? ""
        ) ?? .utf16
        escapeMode = UnicodeEscapeMode(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.escapeMode) ?? ""
        ) ?? .common
        codecSettings = KeyboardCodecSettings(defaults: defaults)
        base64URLSafe = defaults.bool(forKey: SharedKeyboardDefaults.base64URLSafe)
        emojiCarrier = Self.loadEmojiCarrier(from: defaults)
        badApple = defaults.bool(forKey: SharedKeyboardDefaults.badApple)
        includesDakutenLetters = defaults.bool(forKey: SharedKeyboardDefaults.dakutenLetters)
        includesDakutenPunctuation = defaults.bool(forKey: SharedKeyboardDefaults.dakutenPunctuation)
        includesDakutenEmoji = defaults.bool(forKey: SharedKeyboardDefaults.dakutenEmoji)
        includesDakutenWhitespace = defaults.bool(forKey: SharedKeyboardDefaults.dakutenWhitespace)
    }

    deinit {
        deleteRepeatTask?.cancel()
        spaceHoldTask?.cancel()
    }

    var dakutenCategories: Set<DakutenCategory> {
        var result: Set<DakutenCategory> = []
        if includesDakutenLetters { result.insert(.lettersKanaHanNumbers) }
        if includesDakutenPunctuation { result.insert(.punctuationAndSymbols) }
        if includesDakutenEmoji { result.insert(.emoji) }
        if includesDakutenWhitespace { result.insert(.whitespace) }
        return result
    }

    var displayedFavoriteStyles: [TextStyle] {
        favoriteStyleOrder.filter(KeyboardCatalog.displayStyles.contains)
    }

    var displayedStyleGroups: [[TextStyle]] {
        KeyboardCatalog.styleGroups.map { group in group.filter { !favoriteStyles.contains($0) } }.filter { !$0.isEmpty }
    }

    var previewSourceText: String? {
        guard case .plan(let plan) = ReplacementTargetPlanner.plan(for: proxy.context) else { return nil }
        return plan.sourceText
    }

    var operationPreview: KeyboardOperationResult? {
        guard let source = previewSourceText else { return nil }
        return activeOperation.perform(on: source, dakutenCategories: dakutenCategories)
    }

    func stylePreview(_ style: TextStyle, source: String) -> String {
        stylePreviews.get(source, style: style)
    }

    func restorePreview(_ text: String) -> String {
        // Keep the catalog sample bounded. Applying or copying always uses the whole target.
        let sample: String
        switch restoreSource {
        case .style(.invertedBackwards), .style(.reversedBackwards):
            sample = String(text.unicodeScalars.suffix(240))
        default:
            sample = String(text.unicodeScalars.prefix(240))
        }
        return TextRestorer.restore(sample, source: restoreSource)
    }

    var supportsHanRegionalTerms: Bool {
        HanConverter.supportsRegionalTerms(from: hanSourceRegion, to: hanTargetRegion)
    }

    var convertsHanRegionalTerms: Bool {
        hanRegionalTerms && supportsHanRegionalTerms
    }

    private var hanConversion: KeyboardTransformation {
        .han(from: hanSourceRegion, to: hanTargetRegion, regionalTerms: convertsHanRegionalTerms)
    }

    var transformationGroups: [KeyboardTransformationCatalog.Group] {
        KeyboardTransformationCatalog.groups(
            interleaveCharacter: interleaveCharacter,
            customInterleave: customInterleave,
            interleavePosition: interleavePosition,
            zalgoCount: zalgoCount,
            zalgoPlacement: zalgoPlacement,
            zalgoSkipWhitespace: zalgoSkipWhitespace,
            zalgoSeed: zalgoSeed,
            combiningEffect: combiningEffect,
            hanConversion: hanConversion
        )
    }

    var hostContextLimitation: String {
        "iOS may expose only part of a field and can block custom keyboards in secure, phone, or app-restricted fields."
    }

    func reloadSharedSettings() {
        selectedStyle = Self.loadSelectedStyle(from: defaults)
        let storedFavoriteOrder = Self.loadFavoriteOrder(from: defaults)
        favoriteStyleOrder = storedFavoriteOrder
        favoriteStyles = Set(storedFavoriteOrder)
        interleaveCharacter = InterleaveCharacter(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.interleaveCharacter) ?? ""
        ) ?? .space
        interleavePosition = InterleavePosition(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.interleavePosition) ?? ""
        ) ?? .betweenAll
        customInterleave = defaults.string(forKey: SharedKeyboardDefaults.interleaveCustom) ?? ""
        zalgoCount = max(0, min(15, defaults.integer(forKey: SharedKeyboardDefaults.zalgoCount)))
        zalgoPlacement = ZalgoPlacement(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.zalgoPlacement) ?? ""
        ) ?? .both
        zalgoSkipWhitespace = defaults.bool(forKey: SharedKeyboardDefaults.zalgoSkipWhitespace)
        combiningEffect = CombiningEffect(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.combiningEffect) ?? ""
        ) ?? .overline
        let storedHanRegionalTerms = defaults.bool(forKey: SharedKeyboardDefaults.hanRegionalTerms)
        hanSourceRegion = HanRegion(rawValue: defaults.string(forKey: SharedKeyboardDefaults.hanSourceRegion) ?? "") ?? .cn
        hanTargetRegion = HanRegion(rawValue: defaults.string(forKey: SharedKeyboardDefaults.hanTargetRegion) ?? "") ?? .tw
        hanRegionalTerms = storedHanRegionalTerms && supportsHanRegionalTerms
        escapeFormat = UnicodeEscapeFormat(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.escapeFormat) ?? ""
        ) ?? .utf16
        escapeMode = UnicodeEscapeMode(
            rawValue: defaults.string(forKey: SharedKeyboardDefaults.escapeMode) ?? ""
        ) ?? .common
        let storedCodecSettings = KeyboardCodecSettings(defaults: defaults)
        if codecSettings != storedCodecSettings { codecSettings = storedCodecSettings }
        let storedURLSafe = defaults.bool(forKey: SharedKeyboardDefaults.base64URLSafe)
        if base64URLSafe != storedURLSafe { base64URLSafe = storedURLSafe }
        let storedCarrier = Self.loadEmojiCarrier(from: defaults)
        if emojiCarrier != storedCarrier { emojiCarrier = storedCarrier }
        let storedBadApple = defaults.bool(forKey: SharedKeyboardDefaults.badApple)
        if badApple != storedBadApple { badApple = storedBadApple }
        includesDakutenLetters = defaults.bool(forKey: SharedKeyboardDefaults.dakutenLetters)
        includesDakutenPunctuation = defaults.bool(forKey: SharedKeyboardDefaults.dakutenPunctuation)
        includesDakutenEmoji = defaults.bool(forKey: SharedKeyboardDefaults.dakutenEmoji)
        includesDakutenWhitespace = defaults.bool(forKey: SharedKeyboardDefaults.dakutenWhitespace)
        doubleSpacePeriod = defaults.bool(forKey: SharedKeyboardDefaults.doubleSpacePeriod)
    }

    func refreshDocumentContext() {
        cancelTransientInteractionsIfDocumentChanged()
        let context = proxy.context
        if let confirmation = fieldConfirmation,
           proxy.documentIdentifier != confirmation.documentIdentifier || !context.matchesExactText(of: confirmation.context) {
            fieldConfirmation = nil
            notice = "The field, text, or cursor changed. Tap Apply again to preview the current text."
        }
        hasSelection = !(context.selectedText ?? "").isEmpty
        returnLabel = proxy.returnLabel

        switch ReplacementTargetPlanner.plan(for: context) {
        case .plan(let plan):
            switch plan.target {
            case .selection: targetLabel = .selection
            case .sentence: targetLabel = .sentence
            case .availableField: targetLabel = .field
            }
        case .unavailable:
            targetLabel = .sentence
        }
        defaults.set(targetLabel.rawValue, forKey: SharedKeyboardDefaults.target)
        updateContextualCapitalization()
    }

    func keyLabel(for physicalKey: String) -> String {
        switch layout {
        case .option, .optionShift:
            switch MacOptionKeyMap.output(for: physicalKey, shifted: layout == .optionShift) {
            case .text(let text): return text
            case .dead(let accent): return accent.spacing
            }
        default:
            return shiftState.isUppercase ? physicalKey.uppercased() : physicalKey.lowercased()
        }
    }

    func handleKey(_ role: KeyboardKeyRole) {
        notice = nil
        if role != .shift { lastShiftTap = nil }
        switch role {
        case .character(let character): insertPhysicalKey(character)
        case .shift: toggleShift()
        case .delete: deleteOnce()
        case .mode(let mode, _):
            pendingAccent = nil
            layout = mode
            if mode != .letters { shiftState = .off }
        case .option: cycleOptionLayer()
        case .globe: advanceToNextInputMode()
        case .space: insertSpace()
        case .return: insertReturn(longPress: false)
        }
    }

    func toggleShift() {
        if layout == .option {
            lastShiftTap = nil
            layout = .optionShift
            return
        }
        if layout == .optionShift {
            lastShiftTap = nil
            layout = .option
            return
        }

        if shiftState == .capsLocked {
            shiftState = .off
            lastShiftTap = nil
            return
        }

        let now = ContinuousClock.now
        if lastShiftTap.map({ $0.duration(to: now) <= .milliseconds(350) }) == true {
            shiftState = .capsLocked
            lastShiftTap = nil
        } else {
            shiftState = shiftState == .off ? .shifted : .off
            lastShiftTap = now
        }
    }

    func cycleOptionLayer() {
        lastShiftTap = nil
        pendingAccent = nil
        switch layout {
        case .option: layout = .optionShift
        case .optionShift: layout = .letters
        default:
            layout = .option
            shiftState = .off
        }
    }

    private func insertPhysicalKey(_ physicalKey: String) {
        lastShiftTap = nil
        let mapped: String
        switch layout {
        case .option, .optionShift:
            switch MacOptionKeyMap.output(for: physicalKey, shifted: layout == .optionShift) {
            case .dead(let accent):
                if let pendingAccent {
                    proxy.insert(pendingAccent.spacing)
                }
                pendingAccent = accent
                layout = .letters
                return
            case .text(let text):
                mapped = text
            }
        default:
            mapped = shiftState.isUppercase ? physicalKey.uppercased() : physicalKey.lowercased()
        }

        let output: String
        if let pendingAccent {
            output = pendingAccent.compose(with: mapped)
            self.pendingAccent = nil
        } else if let directStyle = KeyboardCatalog.directEntryStyle(selectedStyle) {
            output = UnicodeTransformer.transform(mapped, style: directStyle)
        } else {
            output = mapped
        }
        proxy.insert(output)

        if shiftState == .shifted { shiftState = .off }
        refreshDocumentContext()
    }

    func deleteOnce() {
        lastShiftTap = nil
        if pendingAccent != nil {
            pendingAccent = nil
        } else {
            proxy.deleteBackward()
        }
        refreshDocumentContext()
    }

    func startDeleteRepeat() {
        cancelTransientInteractionsIfDocumentChanged()
        stopDeleteRepeat()
        deleteOnce()
        deleteRepeatTask = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 350_000_000)
            while let self, !Task.isCancelled {
                guard !self.cancelTransientInteractionsIfDocumentChanged() else { return }
                self.deleteOnce()
                try? await Task.sleep(nanoseconds: 75_000_000)
            }
        }
    }

    func stopDeleteRepeat() {
        deleteRepeatTask?.cancel()
        deleteRepeatTask = nil
    }

    func beginSpaceGesture() {
        cancelTransientInteractionsIfDocumentChanged()
        cancelSpaceGesture()
        spaceGestureActive = true
        spaceHoldTask = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 350_000_000)
            guard let self, !Task.isCancelled,
                  !self.cancelTransientInteractionsIfDocumentChanged() else { return }
            self.spaceCursorMode = true
        }
    }

    func updateSpaceDrag(translation: CGFloat) {
        guard !cancelTransientInteractionsIfDocumentChanged(),
              spaceGestureActive, spaceCursorMode else { return }
        let newOffset = Int(translation / cursorCharacterThreshold)
        let delta = newOffset - cursorDragOffset
        guard delta != 0 else { return }
        proxy.adjustCursor(byCharacterOffset: delta)
        cursorDragOffset = newOffset
    }

    func endSpaceGesture() {
        guard !cancelTransientInteractionsIfDocumentChanged(), spaceGestureActive else { return }
        let shouldInsertSpace = !spaceCursorMode
        cancelSpaceGesture()
        if shouldInsertSpace { insertSpace() }
    }

    func cancelSpaceGesture() {
        spaceHoldTask?.cancel()
        spaceHoldTask = nil
        spaceGestureActive = false
        spaceCursorMode = false
        cursorDragOffset = 0
    }

    func cancelTransientInteractions() {
        stopDeleteRepeat()
        cancelSpaceGesture()
        lastShiftTap = nil
    }

    @discardableResult
    func cancelTransientInteractionsIfDocumentChanged() -> Bool {
        let documentIdentifier = proxy.documentIdentifier
        guard documentIdentifier != interactionDocumentIdentifier else { return false }
        interactionDocumentIdentifier = documentIdentifier
        cancelTransientInteractions()
        closeKaomoji()
        return true
    }

    func kaomojiBookmark(for filter: KeyboardKaomojiFilter) -> Int {
        faceBookmarks[filter] ?? 0
    }

    func rememberKaomojiPosition(_ firstIndex: Int, for filter: KeyboardKaomojiFilter) {
        if firstIndex == 0 {
            faceBookmarks[filter] = nil
        } else {
            if faceBookmarks.count >= 80, faceBookmarks[filter] == nil, let other = faceBookmarks.keys.first {
                faceBookmarks[other] = nil
            }
            faceBookmarks[filter] = firstIndex
        }
    }

    func openKaomoji() {
        cancelTransientInteractionsIfDocumentChanged()
        cancelTransientInteractions()
        notice = nil
        isBrowsingKaomoji = true
    }

    func closeKaomoji() {
        if isBrowsingKaomoji { isBrowsingKaomoji = false }
    }

    func insertKaomoji(_ text: String) {
        guard isBrowsingKaomoji, !text.isEmpty, !cancelTransientInteractionsIfDocumentChanged() else { return }
        cancelTransientInteractions()
        pendingAccent = nil
        notice = nil
        // One insertion preserves line breaks, spacing and the editor's normal selection behavior.
        proxy.insert(text)
        refreshDocumentContext()
    }

    func insertSpace() {
        lastShiftTap = nil
        if let pendingAccent {
            proxy.insert(pendingAccent.spacing)
            self.pendingAccent = nil
            return
        }

        let before = proxy.textBeforeCursor ?? ""
        if doubleSpacePeriod,
           !proxy.hasSelection,
           proxy.allowsDoubleSpacePeriod,
           before.last == " ",
           let prior = before.dropLast().last,
           !prior.isWhitespace,
           !prior.isPunctuation {
            proxy.deleteBackward()
            proxy.insert(". ")
        } else {
            proxy.insert(" ")
        }
        shiftState = .off
        refreshDocumentContext()
    }

    func insertReturn(longPress: Bool) {
        lastShiftTap = nil
        if let pendingAccent {
            proxy.insert(pendingAccent.spacing)
            self.pendingAccent = nil
        }
        if longPress && returnLabel == "Send" {
            proxy.insert("\u{2028}")
            notice = "Inserted U+2028. Receiving apps may preserve, replace, reject, or render it differently."
        } else {
            proxy.insert("\n")
        }
        refreshDocumentContext()
    }

    func selectOperation(_ operation: KeyboardOperationDescriptor) {
        activeOperation = operation
        switch operation {
        case .style(let style):
            selectedStyle = style
        case .restore, .transformation, .codec:
            break
        }
    }

    func regenerateZalgo() {
        zalgoSeed = UInt64.random(in: UInt64.min...UInt64.max)
        synchronizeActiveOperationParameters()
    }

    func useSelectionAsEmojiCarrier() {
        let selection = proxy.selectedText ?? ""
        guard UnicodeTransformer.isEmojiCarrier(selection) else {
            notice = KeyboardText.errorDescription(TextCodecError.invalidEmoji)
            return
        }
        emojiCarrier = selection
        notice = nil
    }

    func resetEmojiCarrier() {
        emojiCarrier = SharedKeyboardDefaults.defaultEmojiCarrier
    }

    private func refreshHanConversionDirection() {
        if hanRegionalTerms && !supportsHanRegionalTerms {
            hanRegionalTerms = false
        } else {
            synchronizeActiveOperationParameters()
        }
    }

    private func synchronizeActiveOperationParameters() {
        switch activeOperation {
        case .transformation(.interleave):
            activeOperation = .transformation(
                .interleave(
                    interleaveCharacter,
                    custom: customInterleave,
                    interleavePosition
                )
            )
        case .transformation(.zalgo):
            activeOperation = .transformation(
                .zalgo(
                    count: zalgoCount,
                    placement: zalgoPlacement,
                    skipWhitespace: zalgoSkipWhitespace,
                    seed: zalgoSeed
                )
            )
        case .transformation(.fixedOverlay):
            activeOperation = .transformation(.fixedOverlay(combiningEffect))
        case .transformation(.han):
            activeOperation = .transformation(hanConversion)
        case .codec(.unicodeEncode):
            activeOperation = .codec(.unicodeEncode(escapeFormat))
        case .codec(.unicodeDecode):
            activeOperation = .codec(.unicodeDecode(escapeMode))
        case .codec(.textEncode):
            activeOperation = .codec(codecSettings.textEncode)
        case .codec(.textDecode):
            activeOperation = .codec(codecSettings.textDecode)
        case .codec(.byteConvert), .codec(.byteTranscode):
            activeOperation = .codec(codecSettings.byteConversion)
        case .codec(.jsonEncode):
            activeOperation = .codec(codecSettings.jsonEncode)
        case .codec(.base64Encode):
            activeOperation = .codec(.base64Encode(urlSafe: base64URLSafe))
        case .codec(.emojiEncode):
            activeOperation = .codec(.emojiEncode(carrier: emojiCarrier, badApple: badApple))
        case .codec(.emojiDecode):
            activeOperation = .codec(.emojiDecode(badApple: badApple))
        case .style, .restore, .transformation, .codec:
            break
        }
    }

    func toggleFavorite(_ style: TextStyle) {
        if favoriteStyles.contains(style) {
            favoriteStyles.remove(style)
            favoriteStyleOrder.removeAll { $0 == style }
        } else {
            favoriteStyles.insert(style)
            favoriteStyleOrder.append(style)
        }
        defaults.set(favoriteStyleOrder.map(\.rawValue).joined(separator: ","), forKey: SharedKeyboardDefaults.favoriteStyles)
    }

    func applyActiveOperation() {
        apply(activeOperation)
    }

    func repeatLastOperation() {
        guard let lastSuccessfulOperation else { return }
        apply(lastSuccessfulOperation)
    }

    private func apply(_ operation: KeyboardOperationDescriptor) {
        notice = nil
        fieldConfirmation = nil
        let documentIdentifier = proxy.documentIdentifier
        let context = proxy.context
        switch ReplacementTargetPlanner.plan(for: context) {
        case .unavailable(let reason):
            notice = reason == .contextUnavailable
                ? "This app is not exposing text context to the keyboard."
                : "There is no exposed text to transform."
        case .plan(let plan):
            let result = operation.perform(on: plan.sourceText, dakutenCategories: dakutenCategories)
            guard result.succeeded else {
                notice = result.errorMessage
                return
            }
            if let warning = result.warningMessages.first { notice = warning }
            if plan.requiresConfirmation {
                guard let documentIdentifier, proxy.documentIdentifier == documentIdentifier else {
                    notice = "The text field changed. Tap Apply again to preview the current text."
                    return
                }
                fieldConfirmation = FieldConfirmation(
                    documentIdentifier: documentIdentifier,
                    context: context,
                    plan: plan,
                    output: result.output,
                    operation: operation
                )
            } else {
                completeApply(plan: plan, output: result.output, operation: operation)
            }
        }
    }

    func confirmFieldReplacement() {
        guard let confirmation = fieldConfirmation else { return }
        fieldConfirmation = nil
        let context = proxy.context
        guard proxy.documentIdentifier == confirmation.documentIdentifier,
              context.matchesExactText(of: confirmation.context),
              ReplacementTargetPlanner.plan(for: context) == .plan(confirmation.plan) else {
            notice = "The field, text, or cursor changed. Tap Apply again to preview the current text."
            refreshDocumentContext()
            return
        }
        completeApply(
            plan: confirmation.plan,
            output: confirmation.output,
            operation: confirmation.operation
        )
    }

    func cancelFieldReplacement() {
        fieldConfirmation = nil
    }

    private func completeApply(
        plan: ReplacementPlan,
        output: String,
        operation: KeyboardOperationDescriptor
    ) {
        proxy.apply(output, to: plan.target)
        lastSuccessfulOperation = operation
        activeOperation = operation
        refreshDocumentContext()
    }

    func cut() {
        if !proxy.cutSelection() { notice = "Cut requires text exposed as a selection." }
        refreshDocumentContext()
    }

    func copyResult() {
        guard let result = operationPreview, result.succeeded else { return }
        _ = proxy.copyText(result.output)
    }

    func copy() {
        if !proxy.copySelection() { notice = "Copy requires text exposed as a selection." }
    }

    func paste() {
        if !proxy.paste() { notice = "The clipboard does not contain text." }
        refreshDocumentContext()
    }

    func showTargetHelp() {
        refreshDocumentContext()
        notice = KeyboardText.format("Apply uses Selection, then the sentence at the cursor, then a confirmed Field preview. %@", KeyboardText.string(hostContextLimitation))
    }

    private func updateContextualCapitalization() {
        guard layout == .letters, shiftState != .capsLocked else { return }
        let before = proxy.textBeforeCursor ?? ""
        let shouldCapitalize: Bool

        switch proxy.autocapitalizationType {
        case .none:
            shouldCapitalize = false
        case .allCharacters:
            shouldCapitalize = true
        case .words:
            shouldCapitalize = before.isEmpty || before.last?.isWhitespace == true
        case .sentences:
            let trimmed = before.trimmingCharacters(in: .whitespaces)
            shouldCapitalize = trimmed.isEmpty
                || trimmed.last.map { ".!?…。！？\n".contains($0) } == true
        @unknown default:
            shouldCapitalize = false
        }

        shiftState = shouldCapitalize ? .shifted : .off
    }

    private static func loadSelectedStyle(from defaults: UserDefaults) -> TextStyle {
        let raw = defaults.string(forKey: SharedKeyboardDefaults.selectedStyle) ?? ""
        let parsed = TextStyle(rawValue: raw)
        let style = parsed.flatMap { KeyboardCatalog.displayStyles.contains($0) ? $0 : nil } ?? .sans
        if raw != style.rawValue { defaults.set(style.rawValue, forKey: SharedKeyboardDefaults.selectedStyle) }
        return style
    }

    private static func loadEmojiCarrier(from defaults: UserDefaults) -> String {
        guard let carrier = defaults.string(forKey: SharedKeyboardDefaults.emojiCarrier),
              UnicodeTransformer.isEmojiCarrier(carrier) else {
            return SharedKeyboardDefaults.defaultEmojiCarrier
        }
        return carrier
    }

    private static func loadFavoriteOrder(from defaults: UserDefaults) -> [TextStyle] {
        let raw = defaults.string(forKey: SharedKeyboardDefaults.favoriteStyles) ?? ""
        var seen = Set<TextStyle>()
        let order = raw.split(separator: ",").compactMap { entry -> TextStyle? in
            guard let style = TextStyle(rawValue: String(entry)), KeyboardCatalog.displayStyles.contains(style), seen.insert(style).inserted else { return nil }
            return style
        }
        let encoded = order.map(\.rawValue).joined(separator: ",")
        if raw != encoded { defaults.set(encoded, forKey: SharedKeyboardDefaults.favoriteStyles) }
        return order
    }
}

private extension DocumentContext {
    func matchesExactText(of other: Self) -> Bool {
        // Conversions such as escape encoding depend on the original scalars.
        func matches(_ current: String?, _ original: String?) -> Bool {
            guard let current, let original else { return current == nil && original == nil }
            return current.utf8.elementsEqual(original.utf8)
        }

        return matches(selectedText, other.selectedText)
            && matches(textBeforeCursor, other.textBeforeCursor)
            && matches(textAfterCursor, other.textAfterCursor)
    }
}
