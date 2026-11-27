import SwiftUI
import UnicodeCore
import UniformTypeIdentifiers

#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

struct ContentView: View {
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.scenePhase) private var scenePhase

    @StateObject private var draft = DraftModel(
        text: ProcessInfo.processInfo.environment["UNICODE_IME_TEST_DRAFT"] ?? "Hello · 你好 · こんにちは · 안녕하세요 · 👋"
    )
    @State private var activeSection: FeatureSection = .textStyles
    @State private var textSelection: TextSelection?
    @State private var sectionResults: [FeatureSection: SectionResult] = [:]
    @State private var editorFrames: [FeatureSection: CGRect] = [:]
    @State private var hasObservedInitialActive = false
    @State private var isDropTargeted = false
    @State private var dropAlert: DropAlert?
    @State private var isSettingsPresented = false
    @State private var navigationExpanded = false
    @Namespace private var navigationGeometry
    @State private var isFileImporterPresented = false
    @FocusState private var focusedEditor: FeatureSection?
    @AppStorage("host.readClipboardOnLaunch") private var readsClipboardOnLaunch = true
    @AppStorage("host.readClipboardOnReturn") private var readsClipboardOnReturn = true
    @AppStorage("host.importFileLimitMiB") private var importFileLimitMiB = 1
    @AppStorage("host.appTheme", store: SharedHostSettings.store) private var appTheme = "system"
    @AppStorage("host.appLanguage", store: SharedHostSettings.store) private var appLanguage = "system"
    @AppStorage("host.appearance", store: SharedHostSettings.store) private var appearance = "snowMiku"
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var preferredColorScheme: ColorScheme? {
        switch appTheme {
        case "light": .light
        case "dark": .dark
        default: nil
        }
    }

    private var activeLocale: Locale? {
        appLanguage == "system" ? nil : Locale(identifier: appLanguage)
    }

    private var sidebarSelection: Binding<FeatureSection?> {
        Binding(
            get: { activeSection },
            set: { selection in
                if let selection {
                    activeSection = selection
                }
            }
        )
    }

    private var activeResult: SectionResult? {
        sectionResults[activeSection]
    }

    private var hostCommandContext: HostCommandContext {
        HostCommandContext(
            canCopyResult: activeResult?.canCopy == true,
            copyResult: copyActiveResult,
            pasteAndReplaceInput: pasteAndReplaceInput,
            importTextFile: { isFileImporterPresented = true }
        )
    }

    var body: some View {
        ZStack {
            HostAmbientBackground()

            GeometryReader { geometry in
                sectionContent
                    .safeAreaInset(edge: .leading, spacing: 0) {
                        if geometry.size.width >= 760 { navigationRail }
                    }
                    .safeAreaInset(edge: .bottom, spacing: 0) {
                        if geometry.size.width < 760 { mobileNavigation }
                    }
            }
        }
        .overlay(alignment: .top) { HostNoticeView() }
        .preferredColorScheme(preferredColorScheme)
        .environment(\.locale, activeLocale ?? .current)
        .tint(HostVisuals.brandAccent)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.36), value: appTheme)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.36), value: appearance)
        .onChange(of: scenePhase, initial: true) { _, phase in
            guard phase == .active, !SharedHostSettings.isUITesting else { return }

            if !hasObservedInitialActive {
                hasObservedInitialActive = true
                guard readsClipboardOnLaunch, LaunchClipboardRead.claim() else { return }
                replaceEntireInputFromClipboard(actionName: HostLocalization.string("Read Clipboard on Launch"))
            } else if readsClipboardOnReturn {
                replaceEntireInputFromClipboard(actionName: HostLocalization.string("Read Clipboard on Return"))
            }
        }
        .onPreferenceChange(SectionResultPreferenceKey.self) { results in
            sectionResults = results
        }
        .onPreferenceChange(InputEditorFramePreferenceKey.self) { frames in
            editorFrames = frames
        }
        .simultaneousGesture(
            SpatialTapGesture(coordinateSpace: .global)
                .onEnded { value in
                    guard
                        let focusedEditor,
                        let editorFrame = editorFrames[focusedEditor],
                        !editorFrame.contains(value.location)
                    else {
                        return
                    }
                    self.focusedEditor = nil
                }
        )
        .focusedSceneValue(\.hostCommandContext, hostCommandContext)
        #if os(macOS)
        .onCopyCommand {
            guard let activeResult, activeResult.canCopy else { return [] }
            return [NSItemProvider(object: activeResult.output as NSString)]
        }
        #endif
        .onDrop(
            of: [UTType.fileURL.identifier, UTType.plainText.identifier],
            isTargeted: $isDropTargeted,
            perform: handleDrop
        )
        .overlay {
            if isDropTargeted {
                RoundedRectangle(cornerRadius: 12)
                    .fill(Color.accentColor.opacity(0.08))
                    .stroke(Color.accentColor, lineWidth: 2)
                    .padding(4)
                    .allowsHitTesting(false)
            }
        }
        .fileImporter(
            isPresented: $isFileImporterPresented,
            allowedContentTypes: [.text],
            allowsMultipleSelection: false,
            onCompletion: handleFileImporterResult
        )
        .sheet(isPresented: $isSettingsPresented) {
            HostSettingsView()
        }
        .alert(item: $dropAlert) { alert in
            switch alert.kind {
            case .error(let message):
                Alert(
                    title: Text(alert.title),
                    message: Text(message),
                    dismissButton: .default(Text("OK"))
                )
            case .confirm(let file):
                Alert(
                    title: Text(alert.title),
                    message: Text(
                        HostLocalization.format(
                            "Import %@ (%@)?",
                            file.name,
                            file.formattedSize
                        )
                    ),
                    primaryButton: .cancel(),
                    secondaryButton: .default(Text("Import")) {
                        importTextFile(file)
                    }
                )
            }
        }
    }

    private var mobileNavigation: some View {
        HStack(spacing: 12) {
            HStack(spacing: 4) {
                ForEach(FeatureSection.allCases) { section in navigationButton(section, expanded: true) }
            }
            .padding(6).hostGlassCard(cornerRadius: 28)
            Button { isSettingsPresented = true } label: {
                Image(systemName: "gearshape").frame(width: 48, height: 48)
            }
            .buttonStyle(HostGlassButtonStyle(shape: .circle)).accessibilityLabel("Settings").accessibilityIdentifier("settings")
        }
        .padding(.horizontal, 16).padding(.bottom, 10)
    }

    private var navigationRail: some View {
        Color.clear.frame(width: 88)
            .overlay(alignment: .topLeading) {
                VStack(spacing: 14) {
                    Text("U").font(.title.bold()).frame(height: 44).foregroundStyle(HostVisuals.brandAccent).accessibilityLabel("Unicode IME")
                    ForEach(FeatureSection.allCases) { section in navigationButton(section, expanded: navigationExpanded) }
                    Spacer()
                    Button { isSettingsPresented = true } label: {
                        Image(systemName: "gearshape").frame(width: 44, height: 44)
                    }
                    .buttonStyle(HostGlassButtonStyle(shape: .circle)).accessibilityLabel("Settings").accessibilityIdentifier("settings")
                }
                .padding(10).frame(width: navigationExpanded ? 220 : 72)
                .hostGlassCard(cornerRadius: 28).padding(8)
                .onHover { navigationExpanded = $0 }
                .animation(reduceMotion ? nil : .easeInOut(duration: 0.2), value: navigationExpanded)
            }
            .zIndex(2)
    }

    private var sectionContent: some View {
        NavigationStack {
            FeatureSectionView(
                section: activeSection, draft: draft, textSelection: $textSelection,
                focusedEditor: $focusedEditor, openSettings: { isSettingsPresented = true },
                importTextFile: { isFileImporterPresented = true }
            )
            .toolbarBackground(.hidden)
        }
    }

    private func navigationButton(_ section: FeatureSection, expanded: Bool) -> some View {
        Button {
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.36)) { activeSection = section }
        } label: {
            VStack(spacing: 4) {
                Image(systemName: section.symbolName).font(.title3)
                if expanded { Text(section.title).font(.caption).lineLimit(1) }
            }
            .frame(maxWidth: .infinity, minHeight: 44)
            .padding(.horizontal, expanded ? 6 : 0)
            .padding(.vertical, 4)
            .background {
                if activeSection == section {
                    Capsule().fill(HostVisuals.brandAccent.opacity(0.16))
                        .matchedGeometryEffect(id: "selected-section", in: navigationGeometry)
                }
            }
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(section.title)
        .accessibilityAddTraits(activeSection == section ? .isSelected : [])
        .accessibilityIdentifier("section-\(section.rawValue)")
        .help(section.title)
    }

    private func copyActiveResult() {
        guard let activeResult, activeResult.canCopy else { return }
        HostClipboard.writeText(activeResult.output)
    }

    private func pasteAndReplaceInput() {
        replaceEntireInputFromClipboard(actionName: HostLocalization.string("Paste and Replace Input"))
    }

    private func replaceEntireInputFromClipboard(actionName: String) {
        guard let clipboardText = HostClipboard.readText() else { return }
        replaceEntireInput(with: clipboardText, actionName: actionName)
    }

    private func replaceEntireInput(with text: String, actionName: String) {
        textSelection = nil
        draft.replaceText(with: text, actionName: actionName)
    }

    private func handleFileImporterResult(_ result: Result<[URL], Error>) {
        switch result {
        case .success(let urls):
            guard let url = urls.first else { return }
            prepareDroppedFile(at: url)
        case .failure(let error):
            guard (error as NSError).code != NSUserCancelledError else { return }
            showDropError(
                HostLocalization.format(
                    "The file could not be selected: %@",
                    error.localizedDescription
                )
            )
        }
    }

    private func handleDrop(providers: [NSItemProvider]) -> Bool {
        guard let provider = providers.first else { return false }

        if provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) {
            provider.loadItem(forTypeIdentifier: UTType.fileURL.identifier, options: nil) { item, error in
                guard error == nil, let url = Self.fileURL(from: item) else {
                    Task { @MainActor in
                        showDropError("The file URL could not be read.")
                    }
                    return
                }

                Task { @MainActor in
                    prepareDroppedFile(at: url)
                }
            }
            return true
        }

        guard provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) else {
            return false
        }

        provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { item, error in
            guard error == nil, let text = Self.plainText(from: item) else {
                Task { @MainActor in
                    showDropError("The dropped text could not be read.")
                }
                return
            }

            Task { @MainActor in
                replaceEntireInput(with: text, actionName: HostLocalization.string("Import Dropped Text"))
            }
        }
        return true
    }

    nonisolated private static func fileURL(from item: NSSecureCoding?) -> URL? {
        if let url = item as? URL {
            return url
        }
        if let data = item as? Data {
            return NSURL(absoluteURLWithDataRepresentation: data, relativeTo: nil) as URL
        }
        return nil
    }

    nonisolated private static func plainText(from item: NSSecureCoding?) -> String? {
        if let text = item as? String {
            return text
        }
        if let text = item as? NSString {
            return text as String
        }
        if let data = item as? Data {
            return String(data: data, encoding: .utf8)
        }
        return nil
    }

    private func prepareDroppedFile(at url: URL) {
        let accessedSecurityScope = url.startAccessingSecurityScopedResource()
        defer {
            if accessedSecurityScope {
                url.stopAccessingSecurityScopedResource()
            }
        }

        do {
            let values = try url.resourceValues(forKeys: [
                .contentTypeKey,
                .fileSizeKey,
                .isRegularFileKey,
                .nameKey
            ])
            guard values.isRegularFile == true else {
                showDropError("Only regular text files can be imported.")
                return
            }

            let contentTypeIsText = values.contentType?.conforms(to: .text) == true
            let extensionIsText = UTType(filenameExtension: url.pathExtension)?.conforms(to: .text) == true
            guard contentTypeIsText || extensionIsText else {
                showDropError("The file is not a supported text file.")
                return
            }
            guard let byteSize = values.fileSize else {
                showDropError("The file size is unavailable.")
                return
            }

            let byteLimit = Int64(importFileLimitMiB) * 1_048_576
            guard Int64(byteSize) <= byteLimit else {
                showDropError(
                    HostLocalization.format(
                        "The file is %@, which exceeds the %lld MiB limit.",
                        ByteCountFormatter.string(
                            fromByteCount: Int64(byteSize),
                            countStyle: .file
                        ),
                        Int64(importFileLimitMiB)
                    )
                )
                return
            }

            let file = PendingTextFile(
                url: url,
                name: values.name ?? url.lastPathComponent,
                byteSize: Int64(byteSize)
            )
            dropAlert = DropAlert(
                title: HostLocalization.string("Import Text File"),
                kind: .confirm(file)
            )
        } catch {
            showDropError(
                HostLocalization.format(
                    "The file metadata could not be read: %@",
                    error.localizedDescription
                )
            )
        }
    }

    private func importTextFile(_ file: PendingTextFile) {
        Task {
            do {
                let text = try await Task.detached {
                    let accessedSecurityScope = file.url.startAccessingSecurityScopedResource()
                    defer {
                        if accessedSecurityScope {
                            file.url.stopAccessingSecurityScopedResource()
                        }
                    }
                    var usedEncoding = String.Encoding.utf8
                    return try String(contentsOf: file.url, usedEncoding: &usedEncoding)
                }.value
                replaceEntireInput(with: text, actionName: HostLocalization.string("Import Text File"))
                HostNotices.shared.show("Imported")
            } catch {
                showDropError(
                    HostLocalization.format(
                        "The text file could not be imported: %@",
                        error.localizedDescription
                    )
                )
            }
        }
    }

    private func showDropError(_ message: String) {
        dropAlert = DropAlert(
            title: HostLocalization.string("Unable to Import"),
            kind: .error(HostLocalization.string(message))
        )
    }
}

private struct PendingTextFile: Sendable {
    let url: URL
    let name: String
    let byteSize: Int64

    var formattedSize: String {
        ByteCountFormatter.string(fromByteCount: byteSize, countStyle: .file)
    }
}

private struct DropAlert: Identifiable {
    enum Kind {
        case error(String)
        case confirm(PendingTextFile)
    }

    let id = UUID()
    let title: String
    let kind: Kind
}

private enum FeatureSection: String, CaseIterable, Identifiable {
    case textStyles
    case transformations
    case unicodeEscapes

    var id: Self { self }

    var title: String {
        switch self {
        case .textStyles: HostLocalization.string("Text Styles")
        case .transformations: HostLocalization.string("Transformations")
        case .unicodeEscapes: HostLocalization.string("Unicode Escapes")
        }
    }

    var symbolName: String {
        switch self {
        case .textStyles: "textformat"
        case .transformations: "wand.and.stars"
        case .unicodeEscapes: "chevron.left.forwardslash.chevron.right"
        }
    }
}

struct SectionResult: Equatable {
    let output: String
    let canCopy: Bool

    static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.canCopy == rhs.canCopy && lhs.output.utf8.elementsEqual(rhs.output.utf8)
    }
}

private struct SectionResultPreferenceKey: PreferenceKey {
    static let defaultValue: [FeatureSection: SectionResult] = [:]

    static func reduce(
        value: inout [FeatureSection: SectionResult],
        nextValue: () -> [FeatureSection: SectionResult]
    ) {
        value.merge(nextValue()) { _, latest in latest }
    }
}

private struct InputEditorFramePreferenceKey: PreferenceKey {
    static let defaultValue: [FeatureSection: CGRect] = [:]

    static func reduce(
        value: inout [FeatureSection: CGRect],
        nextValue: () -> [FeatureSection: CGRect]
    ) {
        value.merge(nextValue()) { _, latest in latest }
    }
}

private struct FeatureSectionView: View {
    let section: FeatureSection
    @ObservedObject var draft: DraftModel
    @Binding var textSelection: TextSelection?
    var focusedEditor: FocusState<FeatureSection?>.Binding
    let openSettings: () -> Void
    let importTextFile: () -> Void
    @State private var scrollToBottomRequest = 0
    @State private var resultExpanded = false

    var body: some View {
        ZStack {
            TextStylesPanel(
                section: .textStyles, draft: draft, textSelection: $textSelection,
                focusedEditor: focusedEditor, scrollToBottomRequest: section == .textStyles ? scrollToBottomRequest : 0,
                importTextFile: importTextFile, isActive: section == .textStyles, isFullResultPresented: $resultExpanded
            )
            .opacity(section == .textStyles ? 1 : 0)
            .allowsHitTesting(section == .textStyles)
            .disabled(section != .textStyles)
            .accessibilityHidden(section != .textStyles)
            TransformationsPanel(
                section: .transformations, draft: draft, textSelection: $textSelection,
                focusedEditor: focusedEditor, scrollToBottomRequest: section == .transformations ? scrollToBottomRequest : 0,
                importTextFile: importTextFile, isActive: section == .transformations, isFullResultPresented: $resultExpanded
            )
            .opacity(section == .transformations ? 1 : 0)
            .allowsHitTesting(section == .transformations)
            .disabled(section != .transformations)
            .accessibilityHidden(section != .transformations)
            UnicodeEscapesPanel(
                section: .unicodeEscapes, draft: draft, textSelection: $textSelection,
                focusedEditor: focusedEditor, scrollToBottomRequest: section == .unicodeEscapes ? scrollToBottomRequest : 0,
                importTextFile: importTextFile, isActive: section == .unicodeEscapes, isResultPopoverPresented: $resultExpanded
            )
            .opacity(section == .unicodeEscapes ? 1 : 0)
            .allowsHitTesting(section == .unicodeEscapes)
            .disabled(section != .unicodeEscapes)
            .accessibilityHidden(section != .unicodeEscapes)
        }
        .navigationTitle(section.title)
        .toolbar {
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

private struct InputEditor: View {
    let section: FeatureSection
    @ObservedObject var draft: DraftModel
    @Binding var textSelection: TextSelection?
    var focusedEditor: FocusState<FeatureSection?>.Binding
    let importTextFile: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            TextEditor(
                text: Binding {
                    draft.text
                } set: { newText in
                    draft.replaceText(with: newText, actionName: HostLocalization.string("Edit Text"))
                },
                selection: $textSelection
            )
            .font(.body.monospaced())
            .scrollContentBackground(.hidden)
            .frame(minHeight: 100, maxHeight: 180)
            .padding(10)
            .background(HostVisuals.opaqueCardBackground.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(.primary.opacity(0.08), lineWidth: 1)
            }
            .background {
                GeometryReader { proxy in
                    Color.clear.preference(
                        key: InputEditorFramePreferenceKey.self,
                        value: [section: proxy.frame(in: .global)]
                    )
                }
            }
            .focused(focusedEditor, equals: section)
            .accessibilityLabel("Unicode input")
            .accessibilityIdentifier("unicode-input")

            ViewThatFits(in: .horizontal) {
                HStack(spacing: 12) {
                    importButtons(expanded: false)
                }

                VStack(spacing: 12) {
                    importButtons(expanded: true)
                }
                .frame(maxWidth: .infinity)
            }
        }
    }

    @ViewBuilder
    private func importButtons(expanded: Bool) -> some View {
        Button {
            guard let clipboardText = HostClipboard.readText() else { HostNotices.shared.show("No text on clipboard"); return }
            textSelection = nil
            draft.replaceText(with: clipboardText, actionName: HostLocalization.string("Read Clipboard"))
            HostNotices.shared.show("Pasted")
        } label: {
            Label("Read Clipboard", systemImage: "doc.on.clipboard").labelStyle(.iconOnly)
        }
        .buttonStyle(HostGlassButtonStyle(shape: .circle))
        .accessibilityLabel("Read Clipboard")
        .help("Read Clipboard")
        .accessibilityIdentifier("read-clipboard")

    }
}

struct HostSettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage("host.appearance", store: SharedHostSettings.store) private var appearance = "snowMiku"
    @AppStorage("host.blurRadiusPx", store: SharedHostSettings.store) private var blurRadius = 14.0
    @AppStorage("host.appTheme", store: SharedHostSettings.store)
    private var appTheme = "system"
    @AppStorage("host.appLanguage", store: SharedHostSettings.store)
    private var appLanguage = "system"
    @AppStorage("host.readClipboardOnLaunch") private var readsClipboardOnLaunch = true
    @AppStorage("host.readClipboardOnReturn") private var readsClipboardOnReturn = true
    @AppStorage("host.importFileLimitMiB") private var importFileLimitMiB = 1
    @AppStorage("keyboard.doubleSpacePeriod", store: SharedHostSettings.store)
    private var keyboardDoubleSpacePeriod = false

    private var preferredColorScheme: ColorScheme? {
        switch appTheme {
        case "light": .light
        case "dark": .dark
        default: nil
        }
    }

    private var activeLocale: Locale? {
        appLanguage == "system" ? nil : Locale(identifier: appLanguage)
    }

    var body: some View {
        ZStack {
            HostAmbientBackground()
            VStack(spacing: 0) {
                HStack {
                    Text("Settings").font(.headline)
                    Spacer()
                    Button { dismiss() } label: { Label("Close", systemImage: "xmark").labelStyle(.iconOnly).frame(width: 44, height: 44) }
                        .buttonStyle(HostGlassButtonStyle(shape: .circle)).accessibilityLabel("Close").accessibilityIdentifier("close-settings")
                }
                .padding(.horizontal, 20).padding(.top, 12)
                HostCatalog {
                Section("Appearance") {
                    Text("Interface Style").font(.subheadline)
                    HostSegmentedControl(values: ["liquidGlass", "snowMiku"], selection: $appearance) { value in
                        value == "snowMiku" ? "雪ミク" : HostLocalization.string("Liquid Glass")
                    }
                    .accessibilityIdentifier("appearance-style")
                    HStack {
                        Text("Blur Amount")
                        Slider(value: $blurRadius, in: 0...42, step: 1)
                            .accessibilityLabel("Blur Amount")
                        Text("\(Int(blurRadius))").monospacedDigit().frame(minWidth: 28)
                    }
                    .accessibilityIdentifier("blur-amount")
                }
                Section("Theme") {
                    HostSegmentedControl(values: ["system", "light", "dark"], selection: $appTheme) { value in
                        HostLocalization.string(value == "system" ? "System" : value == "light" ? "Light" : "Dark")
                    }
                    .accessibilityIdentifier("theme-preference")
                }

                Section("Language") {
                    Picker("Language", selection: $appLanguage) {
                        Text(HostLocalization.string("System Default")).tag("system")
                        Text("English").tag("en")
                        Text("日本語").tag("ja")
                        Text("简体中文").tag("zh-Hans")
                    }
                    .accessibilityIdentifier("language-preference")
                }

                Section("Clipboard") {
                    Toggle("Read Clipboard on Launch", isOn: $readsClipboardOnLaunch)
                    Text("Reads clipboard text once when the process first becomes active.")
                        .font(.callout)
                        .foregroundStyle(.secondary)

                    Toggle("Read Clipboard When Returning", isOn: $readsClipboardOnReturn)
                    Text("Reads clipboard text whenever the app later returns to active use.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                }

                Section("Text Files") {
                    Stepper(
                        HostLocalization.format(
                            "Maximum file size: %lld MiB",
                            Int64(importFileLimitMiB)
                        ),
                        value: $importFileLimitMiB,
                        in: 1...100
                    )
                    Text("Files above this limit are rejected from their metadata before the app reads their contents.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                }

                #if os(iOS)
                Section("Keyboard Setup") {
                    Text("1. Open Settings › General › Keyboard › Keyboards › Add New Keyboard.\n2. Choose Unicode IME Keyboard.\n3. Open it in the keyboard list and enable Allow Full Access.")
                        .font(.callout)
                    Text("Full Access is used only to share your Unicode IME settings and for Cut, Copy, or Paste when you explicitly tap those keyboard toolbar buttons. Unicode IME has no networking.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                    Link(
                        "Open Unicode IME Settings",
                        destination: URL(string: UIApplication.openSettingsURLString)!
                    )
                }

                Section("Keyboard Typing") {
                    Toggle("Double-Space Period", isOn: $keyboardDoubleSpacePeriod)
                    Text("Off by default. The keyboard suppresses this shortcut in URL, email, search, phone, and numeric fields.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                }

                Section("Keyboard Limitations") {
                    Text("iOS may expose only part of a field and may disallow custom keyboards in secure, phone, or app-restricted fields. Sentence targeting uses the text the host app exposes; Field replacement always asks for confirmation.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                }
                #endif
            }
            .scrollContentBackground(.hidden)
            }
        }
        .hostGlassCard(cornerRadius: 28)
        .presentationBackground(.clear)
        .preferredColorScheme(preferredColorScheme)
        .environment(\.locale, activeLocale ?? .current)
        .tint(HostVisuals.brandAccent)
        .frame(minWidth: 340, idealWidth: 480, minHeight: 400, idealHeight: 620)
    }
}

private enum EditorTarget {
    case wholeInput
    case selection(Range<String.Index>)
    case unavailable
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
    case brailleEncode
    case brailleDecode
    case fractionSuperSubscript
    case fractionPlainSlash
    case fractionNumerator
    case fractionDenominator
    case fractionVulgar
    case interleave
    case zalgo
    case fixedOverlay
    case percentEncode
    case percentDecode
    case idnEncode
    case idnDecode
    case dakuten
    case handakuten
    case halfwidthKatakana
    case fullwidth
    case hiragana
    case katakana
    case han
    case tag

    var id: Self { self }

    var title: String {
        switch self {
        case .brailleEncode: HostLocalization.string("Encode")
        case .brailleDecode: HostLocalization.string("Decode")
        case .fractionSuperSubscript: FractionStyle.superSubscript.hostLocalizedTitle
        case .fractionPlainSlash: FractionStyle.plainSlash.hostLocalizedTitle
        case .fractionNumerator: FractionStyle.numerator.hostLocalizedTitle
        case .fractionDenominator: FractionStyle.denominator.hostLocalizedTitle
        case .fractionVulgar: FractionStyle.vulgar.hostLocalizedTitle
        case .interleave: HostLocalization.string("Interleave")
        case .zalgo: HostLocalization.string("Zalgo")
        case .fixedOverlay: HostLocalization.string("Fixed Overlay")
        case .percentEncode: HostLocalization.string("URL Percent Encode")
        case .percentDecode: HostLocalization.string("URL Percent Decode")
        case .idnEncode: HostLocalization.string("IDN Encode")
        case .idnDecode: HostLocalization.string("IDN Decode")
        case .dakuten: HostLocalization.string("Dakuten")
        case .handakuten: HostLocalization.string("Handakuten")
        case .halfwidthKatakana: HostLocalization.string("Halfwidth")
        case .fullwidth: HostLocalization.string("Fullwidth")
        case .hiragana: HostLocalization.string("Hiragana")
        case .katakana: HostLocalization.string("Katakana")
        case .han: HostLocalization.string("Han Character Conversion")
        case .tag: HostLocalization.string("Tag Characters")
        }
    }

    var detail: String {
        switch self {
        case .brailleEncode: HostLocalization.string("English text to six-dot Unicode Braille")
        case .brailleDecode: HostLocalization.string("Six-dot Unicode Braille to English text")
        case .fractionSuperSubscript: HostLocalization.string("Superscript numerator, fraction slash, subscript denominator")
        case .fractionPlainSlash: HostLocalization.string("One space on each side of an ASCII slash")
        case .fractionNumerator: HostLocalization.string("Superscript numerator component")
        case .fractionDenominator: HostLocalization.string("Subscript denominator component")
        case .fractionVulgar: HostLocalization.string("One precomposed character when Unicode defines it")
        case .interleave: HostLocalization.string("Insert, replace, or remove whitespace and dash characters")
        case .zalgo: HostLocalization.string("Random combining marks with configurable count and placement")
        case .fixedOverlay: HostLocalization.string("Apply one cataloged combining overlay to every grapheme")
        case .percentEncode: HostLocalization.string("Encode non-ASCII UTF-8 bytes while preserving ASCII")
        case .percentDecode: HostLocalization.string("Decode embedded percent byte runs as UTF-8")
        case .idnEncode: HostLocalization.string("Convert a Unicode domain to validated ASCII labels")
        case .idnDecode: HostLocalization.string("Convert validated ASCII labels to Unicode")
        case .dakuten: HostLocalization.string("Append a combining voiced sound mark to selected categories")
        case .handakuten: HostLocalization.string("Append a combining semi-voiced sound mark to selected categories")
        case .halfwidthKatakana: HostLocalization.string("Convert letters, numbers, punctuation and Katakana to halfwidth")
        case .fullwidth: HostLocalization.string("Convert supported halfwidth characters to fullwidth")
        case .hiragana: HostLocalization.string("Convert Katakana to Hiragana")
        case .katakana: HostLocalization.string("Convert Hiragana to Katakana")
        case .han: HostLocalization.string("Convert Han characters between Chinese, Japanese, and Korean forms")
        case .tag: HostLocalization.string("Convert printable ASCII to invisible Unicode tag characters")
        }
    }

    var symbolName: String {
        switch self {
        case .brailleEncode: "character.book.closed"
        case .brailleDecode: "textformat.abc"
        case .fractionSuperSubscript: "textformat.superscript"
        case .fractionPlainSlash: "divide"
        case .fractionNumerator: "arrow.up"
        case .fractionDenominator: "arrow.down"
        case .fractionVulgar: "number"
        case .interleave: "arrow.left.and.right"
        case .zalgo: "sparkles"
        case .fixedOverlay: "square.on.circle"
        case .percentEncode: "percent"
        case .percentDecode: "text.badge.checkmark"
        case .idnEncode: "globe"
        case .idnDecode: "character.cursor.ibeam"
        case .dakuten: "character.ja"
        case .handakuten: "circle.dotted"
        case .halfwidthKatakana: "rectangle.compress.vertical"
        case .fullwidth: "rectangle.expand.vertical"
        case .hiragana: "character.ja"
        case .katakana: "character.ja"
        case .han: "character"
        case .tag: "eye.slash"
        }
    }

    var actionName: String {
        switch self {
        case .brailleEncode: HostLocalization.string("Encode Braille")
        case .brailleDecode: HostLocalization.string("Decode Braille")
        case .fractionSuperSubscript,
             .fractionPlainSlash,
             .fractionNumerator,
             .fractionDenominator,
             .fractionVulgar:
            HostLocalization.string("Format Fraction")
        case .interleave: HostLocalization.string("Interleave Text")
        case .zalgo: HostLocalization.string("Apply Zalgo")
        case .fixedOverlay: HostLocalization.string("Apply Combining Overlay")
        case .percentEncode: HostLocalization.string("Percent Encode")
        case .percentDecode: HostLocalization.string("Percent Decode")
        case .idnEncode: HostLocalization.string("Encode IDN")
        case .idnDecode: HostLocalization.string("Decode IDN")
        case .dakuten: HostLocalization.string("Apply Dakuten")
        case .handakuten: HostLocalization.string("Apply Handakuten")
        case .halfwidthKatakana: HostLocalization.string("Convert to Halfwidth")
        case .fullwidth: HostLocalization.string("Convert to Fullwidth")
        case .hiragana: HostLocalization.string("Convert to Hiragana")
        case .katakana: HostLocalization.string("Convert to Katakana")
        case .han: HostLocalization.string("Convert Han Characters")
        case .tag: HostLocalization.string("Convert to Tag Characters")
        }
    }

    var fractionStyle: FractionStyle? {
        switch self {
        case .fractionSuperSubscript: .superSubscript
        case .fractionPlainSlash: .plainSlash
        case .fractionNumerator: .numerator
        case .fractionDenominator: .denominator
        case .fractionVulgar: .vulgar
        case .brailleEncode,
             .brailleDecode,
             .interleave,
             .zalgo,
             .fixedOverlay,
             .percentEncode,
             .percentDecode,
             .idnEncode,
             .idnDecode,
             .dakuten,
             .handakuten,
             .halfwidthKatakana, .fullwidth, .hiragana, .katakana, .han, .tag:
            nil
        }
    }
}

private struct TransformationsPanel: View {
    let section: FeatureSection
    @ObservedObject var draft: DraftModel
    @Binding var textSelection: TextSelection?
    var focusedEditor: FocusState<FeatureSection?>.Binding
    let scrollToBottomRequest: Int
    let importTextFile: () -> Void
    let isActive: Bool

    @Namespace private var resultGeometry
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var selectedOperation: TransformationOperation = .dakuten
    @State private var isResultPopoverPresented = false
    @Binding var isFullResultPresented: Bool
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

    private var supportsRegionalTerms: Bool {
        HanConverter.supportsRegionalTerms(from: hanSource, to: hanTarget)
    }

    private static let brailleOperations: [TransformationOperation] = [
        .brailleEncode,
        .brailleDecode
    ]

    private static let fractionOperations: [TransformationOperation] = [
        .fractionSuperSubscript,
        .fractionPlainSlash,
        .fractionNumerator,
        .fractionDenominator,
        .fractionVulgar
    ]

    private struct TransformationResult {
        let output: String
        let errorDescription: String?
    }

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

    private var editorTarget: EditorTarget {
        resolvedEditorTarget(for: textSelection, in: draft.text)
    }

    private var targetText: String? {
        guard isActive else { return nil }
        return switch editorTarget {
        case .wholeInput:
            draft.text
        case .selection(let range):
            String(draft.text[range])
        case .unavailable:
            nil
        }
    }

    private var transformationResult: TransformationResult {
        guard let targetText else {
            return TransformationResult(output: "", errorDescription: nil)
        }

        switch selectedOperation {
        case .brailleEncode:
            return TransformationResult(
                output: UnicodeTransformer.encodeBraille(targetText),
                errorDescription: nil
            )
        case .brailleDecode:
            return TransformationResult(
                output: UnicodeTransformer.decodeBraille(targetText),
                errorDescription: nil
            )
        case .fractionSuperSubscript,
             .fractionPlainSlash,
             .fractionNumerator,
             .fractionDenominator,
             .fractionVulgar:
            guard let style = selectedOperation.fractionStyle else {
                return TransformationResult(output: targetText, errorDescription: nil)
            }
            return TransformationResult(
                output: UnicodeTransformer.transformFraction(targetText, style: style),
                errorDescription: nil
            )
        case .interleave:
            return TransformationResult(
                output: UnicodeTransformer.interleave(
                    targetText,
                    character: interleaveCharacter,
                    custom: customInterleave,
                    position: interleavePosition
                ),
                errorDescription: nil
            )
        case .zalgo:
            return TransformationResult(
                output: UnicodeTransformer.applyZalgo(
                    targetText,
                    count: zalgoCount,
                    placement: zalgoPlacement,
                    skipWhitespace: zalgoSkipsWhitespace,
                    seed: zalgoSeed
                ),
                errorDescription: nil
            )
        case .fixedOverlay:
            return TransformationResult(
                output: UnicodeTransformer.applyCombiningEffect(
                    targetText,
                    effect: combiningEffect
                ),
                errorDescription: nil
            )
        case .percentEncode:
            return TransformationResult(
                output: UnicodeTransformer.encodePercent(targetText),
                errorDescription: nil
            )
        case .percentDecode:
            do {
                return TransformationResult(
                    output: try UnicodeTransformer.decodePercent(targetText),
                    errorDescription: nil
                )
            } catch {
                return TransformationResult(
                    output: targetText,
                    errorDescription: HostLocalization.errorDescription(error)
                )
            }
        case .idnEncode:
            do {
                return TransformationResult(
                    output: try UnicodeTransformer.encodeIDN(targetText),
                    errorDescription: nil
                )
            } catch {
                return TransformationResult(
                    output: targetText,
                    errorDescription: HostLocalization.errorDescription(error)
                )
            }
        case .idnDecode:
            do {
                return TransformationResult(
                    output: try UnicodeTransformer.decodeIDN(targetText),
                    errorDescription: nil
                )
            } catch {
                return TransformationResult(
                    output: targetText,
                    errorDescription: HostLocalization.errorDescription(error)
                )
            }
        case .dakuten, .handakuten:
            let mark: KanaCombiningMark = selectedOperation == .dakuten
                ? .dakuten
                : .handakuten
            return TransformationResult(
                output: UnicodeTransformer.applyKanaCombiningMark(
                    targetText,
                    mark: mark,
                    categories: dakutenCategories
                ),
                errorDescription: nil
            )
        case .halfwidthKatakana:
            return TransformationResult(
                output: UnicodeTransformer.toHalfwidth(targetText),
                errorDescription: nil
            )
        case .fullwidth:
            return TransformationResult(output: UnicodeTransformer.toFullwidth(targetText), errorDescription: nil)
        case .hiragana:
            return TransformationResult(output: UnicodeTransformer.toHiragana(targetText), errorDescription: nil)
        case .katakana:
            return TransformationResult(output: UnicodeTransformer.toKatakana(targetText), errorDescription: nil)
        case .han:
            return TransformationResult(
                output: HanConverter.convert(
                    targetText,
                    from: hanSource,
                    to: hanTarget,
                    regionalTerms: supportsRegionalTerms && convertsRegionalTerms
                ),
                errorDescription: nil
            )
        case .tag:
            return TransformationResult(output: UnicodeTransformer.toTagCharacters(targetText), errorDescription: nil)
        }
    }

    private var resultTitle: String {
        let target: String
        switch editorTarget {
        case .wholeInput: target = HostLocalization.string("Entire Input")
        case .selection: target = HostLocalization.string("Selection")
        case .unavailable: target = HostLocalization.string("Multiple Selections Unavailable")
        }
        return HostLocalization.format(
            "Result — %@ — %@",
            target,
            selectedOperation.title
        )
    }

    var body: some View {
        let conversion = transformationResult
        ScrollViewReader { proxy in
            HostCatalog(tiesBalloonsToTitles: true) {
                Section("Input") {
                InputEditor(
                    section: section,
                    draft: draft,
                    textSelection: $textSelection,
                    focusedEditor: focusedEditor,
                    importTextFile: importTextFile
                )
                    .listRowInsets(EdgeInsets())
                    .listRowSeparator(.hidden)
            }
            .listSectionSeparator(.hidden)

            Section {
                operationRow(.dakuten)
                operationRow(.handakuten)

                if selectedOperation == .dakuten || selectedOperation == .handakuten {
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

                if selectedOperation == .han {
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

                if selectedOperation == .interleave {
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

                if selectedOperation == .zalgo {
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

                if selectedOperation == .fixedOverlay {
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

            Section("URL Percent Encoding") {
                operationRow(.percentEncode)
                operationRow(.percentDecode)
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

            Section {
                operationRow(.idnEncode)
                operationRow(.idnDecode)
            } header: {
                Text("Internationalized Domain Names")
            } footer: {
                Text("Encode produces validated nontransitional A-labels. Decode accepts validated A-labels.")
            }

            Section {
                ForEach(Self.brailleOperations) { operation in
                    operationRow(operation)
                }
            } header: {
                Text("Six-Dot Braille")
            } footer: {
                Text("Encode uses common English capitals, numbers, punctuation, and safe contractions. Decode makes deterministic choices for ambiguous standalone cells.")
            }

            Section("Tag") {
                operationRow(.tag)
            }

            }
            .scrollDismissesKeyboard(.never)
            .hostListAppearance()
            .accessibilityIdentifier("catalog-transformations")
            .onChange(of: scrollToBottomRequest) { _, _ in
                if reduceMotion {
                    proxy.scrollTo("native-catalog-bottom", anchor: .bottom)
                } else {
                    withAnimation {
                        proxy.scrollTo("native-catalog-bottom", anchor: .bottom)
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            FloatingResultPane(title: resultTitle) {
                transformationResultDetails(conversion)
            } actions: {
                resultActionRow(conversion, canShowFullResult: true)
            }
            .matchedGeometryEffect(id: "result-pane", in: resultGeometry, isSource: !isFullResultPresented)
            .opacity(isFullResultPresented ? 0 : 1)
            .accessibilityIdentifier("transformation-result-pane")
        }
        .preference(
            key: SectionResultPreferenceKey.self,
            value: [
                .transformations: SectionResult(
                    output: conversion.output,
                    canCopy: !conversion.output.isEmpty && conversion.errorDescription == nil
                )
            ]
        )
        .hostResultOverlay(isPresented: $isFullResultPresented, namespace: resultGeometry) {
            resultPresentation(conversion, canShowFullResult: false)
        }
        .onChange(of: supportsRegionalTerms, initial: true) { _, isSupported in
            if !isSupported {
                convertsRegionalTerms = false
            }
        }
    }

    @ViewBuilder
    private func transformationResultDetails(_ conversion: TransformationResult) -> some View {
        if targetText == nil {
            Label("Multiple text selections are not supported", systemImage: "selection.pin.in.out")
                .foregroundStyle(.secondary)
        } else {
            if let error = conversion.errorDescription {
                Label(error, systemImage: "exclamationmark.triangle.fill")
                    .foregroundStyle(.red)
            }

            if selectedOperation == .tag, !conversion.output.isEmpty {
                Text(HostLocalization.invisibleTagDescription(scalarCount: UnicodeTransformer.tagScalarCount(conversion.output)))
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }
            transformationResultText(conversion.output)
                .font(.body)
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .topLeading)
                .accessibilityLabel("Transformation result")
                .accessibilityIdentifier("transformation-result")
                .accessibilityValue(conversion.output)
        }
    }

    private func resultPresentation(_ conversion: TransformationResult, canShowFullResult: Bool) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(resultTitle).font(.headline)

            if let error = conversion.errorDescription {
                Label(error, systemImage: "exclamationmark.triangle.fill")
                    .foregroundStyle(.red)
            }

            if selectedOperation == .tag, !conversion.output.isEmpty {
                Text(HostLocalization.invisibleTagDescription(scalarCount: UnicodeTransformer.tagScalarCount(conversion.output)))
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }
            ScrollView {
                transformationResultText(conversion.output)
                    .font(.body)
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .topLeading)
            }
            .frame(minHeight: 120, maxHeight: 360)

            Divider()

            resultActionRow(conversion, canShowFullResult: canShowFullResult)
        }
        .padding()
        .frame(
            minWidth: 280,
            idealWidth: 420,
            maxWidth: 520,
            minHeight: 220,
            idealHeight: 360,
            maxHeight: 560,
            alignment: .topLeading
        )
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("transformation-result-popover")
    }

    private func transformationResultText(_ output: String) -> Text {
        Text(output)
            .typesettingLanguage(hanTarget.hostTypesettingLanguage, isEnabled: selectedOperation == .han)
    }

    private func hanRegionPicker(_ title: LocalizedStringKey, selection: Binding<HanRegion>) -> some View {
        Picker(title, selection: selection) {
            ForEach(HanRegion.allCases, id: \.self) { region in
                Text(region.hostLocalizedTitle).tag(region)
            }
        }
        .pickerStyle(.menu)
    }

    private func resultActionRow(_ conversion: TransformationResult, canShowFullResult: Bool) -> some View {
        HostResultActionRow(
            canCopy: !conversion.output.isEmpty && conversion.errorDescription == nil,
            canReplace: !conversion.output.isEmpty && targetText != nil && conversion.errorDescription == nil,
            canClear: !draft.text.isEmpty,
            showsFullResultAction: canShowFullResult,
            canShowFullResult: canShowFullResult && !conversion.output.isEmpty && targetText != nil,
            identifiers: HostResultActionIdentifiers(
                copy: "copy-transformation-result",
                replace: "replace-transformation-input",
                clear: "clear-transformation-input",
                showFullResult: "show-transformation-result"
            ),
            copy: copyResult,
            replace: replaceInput,
            clear: clearInput,
            showFullResult: { isFullResultPresented = true }
        )
    }

    private func operationRow(_ operation: TransformationOperation) -> some View {
        let isSelected = operation == selectedOperation
        let popoverBinding = Binding(
            get: {
                operation == selectedOperation && isResultPopoverPresented
            },
            set: { isPresented in
                if !isPresented {
                    isResultPopoverPresented = false
                }
            }
        )

        return Button {
            if isSelected {
                isFullResultPresented = true
            } else {
                isResultPopoverPresented = false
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
        .popover(isPresented: popoverBinding) {
            resultPresentation(transformationResult, canShowFullResult: false)
                .presentationCompactAdaptation(.popover)
        }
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

    private func replaceInput() {
        let conversion = transformationResult
        guard targetText != nil, conversion.errorDescription == nil else { return }
        var updatedText = draft.text

        switch editorTarget {
        case .wholeInput:
            updatedText = conversion.output
        case .selection(let range):
            updatedText.replaceSubrange(range, with: conversion.output)
        case .unavailable:
            return
        }

        textSelection = nil
        draft.replaceText(with: updatedText, actionName: selectedOperation.actionName)
        isResultPopoverPresented = false
        isFullResultPresented = false
    }

    private func clearInput() {
        textSelection = nil
        draft.replaceText(with: "", actionName: HostLocalization.string("Clear Input"))
        isResultPopoverPresented = false
        isFullResultPresented = false
    }

    private func copyResult() {
        let conversion = transformationResult
        guard !conversion.output.isEmpty, conversion.errorDescription == nil else { return }
        HostClipboard.writeText(conversion.output)
    }
}

private enum UnicodeEscapeOperation: String, CaseIterable, Identifiable {
    case encode
    case decode

    var id: Self { self }

    var title: String {
        switch self {
        case .encode: HostLocalization.string("Encode")
        case .decode: HostLocalization.string("Decode")
        }
    }

    var symbolName: String {
        switch self {
        case .encode: "chevron.left.forwardslash.chevron.right"
        case .decode: "text.badge.checkmark"
        }
    }

    var actionName: String {
        switch self {
        case .encode: HostLocalization.string("Encode Unicode Escapes")
        case .decode: HostLocalization.string("Decode Unicode Escapes")
        }
    }
}

private struct UnicodeEscapesPanel: View {
    let section: FeatureSection
    @ObservedObject var draft: DraftModel
    @Binding var textSelection: TextSelection?
    var focusedEditor: FocusState<FeatureSection?>.Binding
    let scrollToBottomRequest: Int
    let importTextFile: () -> Void
    let isActive: Bool

    @Namespace private var resultGeometry
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var selectedOperation: UnicodeEscapeOperation = .encode
    @Binding var isResultPopoverPresented: Bool
    @AppStorage("host.selectedUnicodeEscapeFormat", store: SharedHostSettings.store)
    private var selectedFormatRawValue = UnicodeEscapeFormat.utf16.rawValue
    @AppStorage("host.selectedUnicodeEscapeMode", store: SharedHostSettings.store)
    private var selectedModeRawValue = UnicodeEscapeMode.common.rawValue

    private var selectedFormat: UnicodeEscapeFormat {
        UnicodeEscapeFormat(rawValue: selectedFormatRawValue) ?? .utf16
    }

    private var selectedMode: UnicodeEscapeMode {
        UnicodeEscapeMode(rawValue: selectedModeRawValue) ?? .common
    }

    private var editorTarget: EditorTarget {
        resolvedEditorTarget(for: textSelection, in: draft.text)
    }

    private var targetText: String? {
        guard isActive else { return nil }
        return switch editorTarget {
        case .wholeInput:
            draft.text
        case .selection(let range):
            String(draft.text[range])
        case .unavailable:
            nil
        }
    }

    private var conversionResult: UnicodeEscapeDecodingResult {
        guard let targetText else {
            return UnicodeEscapeDecodingResult(output: "", issues: [])
        }

        switch selectedOperation {
        case .encode:
            return UnicodeEscapeDecodingResult(
                output: UnicodeTransformer.encodeUnicodeEscapes(
                    targetText,
                    format: selectedFormat
                ),
                issues: []
            )
        case .decode:
            return UnicodeTransformer.decodeUnicodeEscapes(
                targetText,
                mode: selectedMode
            )
        }
    }

    private var resultTitle: String {
        let target: String
        switch editorTarget {
        case .wholeInput: target = HostLocalization.string("Entire Input")
        case .selection: target = HostLocalization.string("Selection")
        case .unavailable: target = HostLocalization.string("Multiple Selections Unavailable")
        }
        return HostLocalization.format(
            "Result — %@ — %@",
            target,
            selectedOperation.title
        )
    }

    var body: some View {
        let conversion = conversionResult
        ScrollViewReader { proxy in
            HostCatalog(tiesBalloonsToTitles: true) {
                Section("Input") {
                    InputEditor(
                    section: section,
                    draft: draft,
                    textSelection: $textSelection,
                    focusedEditor: focusedEditor,
                    importTextFile: importTextFile
                )
                        .listRowInsets(EdgeInsets())
                        .listRowSeparator(.hidden)
                }
                .listSectionSeparator(.hidden)

                Section("Conversion") {
                    HostSegmentedControl(values: Array(UnicodeEscapeOperation.allCases), selection: $selectedOperation) { $0.title }
                    .accessibilityIdentifier("unicode-escape-operation")

                    if selectedOperation == .encode {
                        Picker("Output Format", selection: $selectedFormatRawValue) {
                            ForEach(UnicodeEscapeFormat.allCases) { format in
                                Text(format.hostLocalizedTitle).tag(format.rawValue)
                            }
                        }
                        .accessibilityIdentifier("unicode-escape-format")
                    } else {
                        Picker("Decode Mode", selection: $selectedModeRawValue) {
                            ForEach(UnicodeEscapeMode.allCases) { mode in
                                Text(mode.hostLocalizedTitle).tag(mode.rawValue)
                            }
                        }
                        .accessibilityIdentifier("unicode-escape-mode")
                    }
                }

            }
            .scrollDismissesKeyboard(.never)
            .hostListAppearance()
            .accessibilityIdentifier("catalog-unicodeEscapes")
            .onChange(of: scrollToBottomRequest) { _, _ in
                if reduceMotion {
                    proxy.scrollTo("native-catalog-bottom", anchor: .bottom)
                } else {
                    withAnimation {
                        proxy.scrollTo("native-catalog-bottom", anchor: .bottom)
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            FloatingResultPane(title: resultTitle) {
                unicodeEscapeResultDetails(conversion)
            } actions: {
                resultActionRow(output: conversion.output, canShowFullResult: true)
            }
            .matchedGeometryEffect(id: "result-pane", in: resultGeometry, isSource: !isResultPopoverPresented)
            .opacity(isResultPopoverPresented ? 0 : 1)
            .accessibilityIdentifier("unicode-escape-result-pane")
        }
        .preference(
            key: SectionResultPreferenceKey.self,
            value: [
                .unicodeEscapes: SectionResult(
                    output: conversion.output,
                    canCopy: !conversion.output.isEmpty
                )
            ]
        )
        .hostResultOverlay(isPresented: $isResultPopoverPresented, namespace: resultGeometry) {
            resultPresentation(conversion)
        }
    }

    @ViewBuilder
    private func unicodeEscapeResultDetails(_ conversion: UnicodeEscapeDecodingResult) -> some View {
        if targetText == nil {
            Label("Multiple text selections are not supported", systemImage: "selection.pin.in.out")
                .foregroundStyle(.secondary)
        } else {
            issueLabels(conversion.issues)

            Text(conversion.output)
                .font(.body)
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .topLeading)
                .accessibilityLabel("Unicode escape result")
                .accessibilityIdentifier("unicode-escape-result")
                .accessibilityValue(conversion.output)
        }
    }

    @ViewBuilder
    private func issueLabels(_ issues: [UnicodeConversionError]) -> some View {
        ForEach(Array(issues.enumerated()), id: \.offset) { _, issue in
            Label(issue.hostLocalizedDescription, systemImage: "exclamationmark.triangle.fill")
                .foregroundStyle(.orange)
        }
    }

    private func resultPresentation(_ conversion: UnicodeEscapeDecodingResult) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(resultTitle).font(.headline)

            issueLabels(conversion.issues)

            ScrollView {
                Text(conversion.output)
                    .font(.body)
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .topLeading)
            }
            .frame(minHeight: 120, maxHeight: 360)

            Divider()

            resultActionRow(output: conversion.output, canShowFullResult: false)
        }
        .padding()
        .frame(
            minWidth: 280,
            idealWidth: 420,
            maxWidth: 520,
            minHeight: 220,
            idealHeight: 360,
            maxHeight: 560,
            alignment: .topLeading
        )
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("unicode-escape-result-popover")
    }

    private func resultActionRow(output: String, canShowFullResult: Bool) -> some View {
        HostResultActionRow(
            canCopy: !output.isEmpty,
            canReplace: !output.isEmpty && targetText != nil,
            canClear: !draft.text.isEmpty,
            showsFullResultAction: canShowFullResult,
            canShowFullResult: canShowFullResult && !output.isEmpty && targetText != nil,
            identifiers: HostResultActionIdentifiers(
                copy: "copy-unicode-escape-result",
                replace: "replace-unicode-escape-input",
                clear: "clear-unicode-escape-input",
                showFullResult: "show-unicode-escape-result"
            ),
            copy: copyResult,
            replace: replaceInput,
            clear: clearInput,
            showFullResult: { isResultPopoverPresented = true }
        )
    }

    private func replaceInput() {
        guard targetText != nil else { return }
        let output = conversionResult.output
        var updatedText = draft.text

        switch editorTarget {
        case .wholeInput:
            updatedText = output
        case .selection(let range):
            updatedText.replaceSubrange(range, with: output)
        case .unavailable:
            return
        }

        textSelection = nil
        draft.replaceText(with: updatedText, actionName: selectedOperation.actionName)
        isResultPopoverPresented = false
    }

    private func clearInput() {
        textSelection = nil
        draft.replaceText(with: "", actionName: HostLocalization.string("Clear Input"))
        isResultPopoverPresented = false
    }

    private func copyResult() {
        let output = conversionResult.output
        guard !output.isEmpty else { return }
        HostClipboard.writeText(output)
    }
}

private struct TextStylesPanel: View {
    let section: FeatureSection
    @ObservedObject var draft: DraftModel
    @Binding var textSelection: TextSelection?
    var focusedEditor: FocusState<FeatureSection?>.Binding
    let scrollToBottomRequest: Int
    let importTextFile: () -> Void
    let isActive: Bool

    @Namespace private var resultGeometry
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Binding var isFullResultPresented: Bool
    @State private var stylePreviews = NativeStylePreviews()
    @AppStorage("host.selectedTextStyle", store: SharedHostSettings.store)
    private var selectedStyleRawValue = TextStyle.sans.rawValue
    @AppStorage("host.favoriteTextStyles", store: SharedHostSettings.store)
    private var favoriteStyleRawValues = ""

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

    private var editorTarget: EditorTarget {
        resolvedEditorTarget(for: textSelection, in: draft.text)
    }

    private var targetText: String? {
        guard isActive else { return nil }
        return switch editorTarget {
        case .wholeInput:
            draft.text
        case .selection(let range):
            String(draft.text[range])
        case .unavailable:
            nil
        }
    }

    private var resultTitle: String {
        let target: String
        switch editorTarget {
        case .wholeInput: target = HostLocalization.string("Entire Input")
        case .selection: target = HostLocalization.string("Selection")
        case .unavailable: target = HostLocalization.string("Multiple Selections Unavailable")
        }

        return HostLocalization.format(
            "Result — %@ — %@",
            target,
            selectedStyle.hostLocalizedTitle
        )
    }

    var body: some View {
        let style = selectedStyle
        let output = result(for: style)
        ScrollViewReader { proxy in
            HostCatalog(tiesBalloonsToTitles: true) {
                Section("Input") {
                InputEditor(
                    section: section,
                    draft: draft,
                    textSelection: $textSelection,
                    focusedEditor: focusedEditor,
                    importTextFile: importTextFile
                )
                    .listRowInsets(EdgeInsets())
                    .listRowSeparator(.hidden)
            }
            .listSectionSeparator(.hidden)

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
            .scrollDismissesKeyboard(.never)
            .hostListAppearance()
            .accessibilityIdentifier("catalog-textStyles")
            .onChange(of: scrollToBottomRequest) { _, _ in
                if reduceMotion {
                    proxy.scrollTo("native-catalog-bottom", anchor: .bottom)
                } else {
                    withAnimation {
                        proxy.scrollTo("native-catalog-bottom", anchor: .bottom)
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            FloatingResultPane(title: resultTitle) {
                resultDetails(for: style, output: output)
            } actions: {
                resultActionRow(for: style, output: output, canShowFullResult: true)
            }
            .matchedGeometryEffect(id: "result-pane", in: resultGeometry, isSource: !isFullResultPresented)
            .opacity(isFullResultPresented ? 0 : 1)
            .accessibilityIdentifier("text-style-result-pane")
        }
        .preference(
            key: SectionResultPreferenceKey.self,
            value: [
                .textStyles: SectionResult(
                    output: output,
                    canCopy: !output.isEmpty
                )
            ]
        )
        .hostResultOverlay(isPresented: $isFullResultPresented, namespace: resultGeometry) {
            resultPopover(for: style, output: output)
        }
    }

    private func styleRow(for style: TextStyle) -> some View {
        let isSelected = style == selectedStyle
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
                if isSelected { isFullResultPresented = true }
                else { selectedStyleRawValue = style.rawValue }
            },
            onToggleFavorite: {
                toggleFavorite(style)
            },
            onCopy: {
                copyResult(for: style)
            },
            onReplace: {
                replaceInput(using: style)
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

    @ViewBuilder
    private func resultDetails(for style: TextStyle, output: String) -> some View {
        if targetText == nil {
            Label("Multiple text selections are not supported", systemImage: "selection.pin.in.out")
                .foregroundStyle(.secondary)
        } else {
            if style.isInvisibleOutput, !output.isEmpty {
                Label("Invisible Tag output", systemImage: "eye.slash")
                    .font(.headline)
                Text(tagDescription(for: output))
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }

            Text(output)
                .font(.body)
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .topLeading)
                .accessibilityLabel("Converted result")
                .accessibilityValue(resultDescription(output, style: style))
                .accessibilityIdentifier("converted-result")
        }
    }

    private func resultPopover(for style: TextStyle, output: String) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(resultTitle).font(.headline)

            if targetText == nil {
                ContentUnavailableView(
                    "Multiple Selections",
                    systemImage: "selection.pin.in.out",
                    description: Text("Use one selection or place the insertion point to transform the entire input.")
                )
            } else {
                if style.isInvisibleOutput, !output.isEmpty {
                    Text(tagDescription(for: output))
                        .font(.callout)
                        .foregroundStyle(.secondary)
                }

                ScrollView {
                    Text(output)
                        .font(.body)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .topLeading)
                }
                .frame(minHeight: 120, maxHeight: 360)

                Divider()

                resultActionRow(for: style, output: output, canShowFullResult: false)
            }
        }
        .padding()
        .frame(
            minWidth: 280,
            idealWidth: 420,
            maxWidth: 520,
            minHeight: 220,
            idealHeight: 360,
            maxHeight: 560,
            alignment: .topLeading
        )
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("style-result-popover")
    }

    private func resultActionRow(
        for style: TextStyle,
        output: String,
        canShowFullResult: Bool
    ) -> some View {
        HostResultActionRow(
            canCopy: !output.isEmpty,
            canReplace: !output.isEmpty && targetText != nil,
            canClear: !draft.text.isEmpty,
            showsFullResultAction: canShowFullResult,
            canShowFullResult: canShowFullResult && !output.isEmpty && targetText != nil,
            identifiers: HostResultActionIdentifiers(
                copy: "copy-result",
                replace: "replace-input",
                clear: "clear-input",
                showFullResult: "show-text-style-result"
            ),
            copy: { copyResult(for: style) },
            replace: { replaceInput(using: style) },
            clear: clearInput,
            showFullResult: { isFullResultPresented = true }
        )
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

    private func resultDescription(_ output: String, style: TextStyle) -> String {
        if output.isEmpty {
            return HostLocalization.string("No input")
        }
        return style.isInvisibleOutput ? tagDescription(for: output) : output
    }

    private func tagDescription(for output: String) -> String {
        let count = output.unicodeScalars.count {
            (0xE0020...0xE007E).contains($0.value)
        }
        return HostLocalization.invisibleTagDescription(scalarCount: count)
    }

    private func replaceInput(using style: TextStyle) {
        guard let targetText else { return }
        let replacement = UnicodeTransformer.transform(targetText, style: style)
        var updatedText = draft.text

        switch editorTarget {
        case .wholeInput:
            updatedText = replacement
        case .selection(let range):
            updatedText.replaceSubrange(range, with: replacement)
        case .unavailable:
            return
        }

        textSelection = nil
        draft.replaceText(with: updatedText, actionName: HostLocalization.string("Replace Input"))
        isFullResultPresented = false
    }

    private func clearInput() {
        textSelection = nil
        draft.replaceText(with: "", actionName: HostLocalization.string("Clear Input"))
        isFullResultPresented = false
    }

    private func copyResult(for style: TextStyle) {
        let output = result(for: style)
        guard !output.isEmpty else { return }
        HostClipboard.writeText(output)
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

private extension View {
    @ViewBuilder
    func hostListAppearance() -> some View {
#if canImport(UIKit)
        self
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(Color.clear)
#elseif canImport(AppKit)
        self
            .listStyle(.inset)
            .scrollContentBackground(.hidden)
            .background(Color.clear)
#else
        self
#endif
    }
}

#Preview {
    ContentView()
}
