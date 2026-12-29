import SwiftUI
import UnicodeCore
import UniformTypeIdentifiers

#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

struct ContentView: View {
    @Environment(\.scenePhase) private var scenePhase

    @StateObject private var draft = DraftModel.forWindow()
    @State private var requestedSection: FeatureSection = .textStyles
    @State private var pageOpacity = 1.0
    @State private var catalogOpacity = 1.0
    @State private var restoreOpacity = 1.0
    @State private var moreOpen = false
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
    @AppStorage("host.readClipboardOnLaunch") private var readsClipboardOnLaunch = false
    @AppStorage("host.readClipboardOnReturn") private var readsClipboardOnReturn = false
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
                    .environment(\.hostViewportSize, geometry.size)
                    .environment(\.hostEditorFocused, focusedEditor != nil)
                    .opacity(pageOpacity)
                    .allowsHitTesting(!moreOpen && pageOpacity == 1)
                    .accessibilityHidden(moreOpen)
                    .safeAreaInset(edge: .leading, spacing: 0) {
                        if geometry.size.width >= 760 { navigationRail }
                    }
                    .safeAreaInset(edge: .bottom, spacing: 0) {
                        if geometry.size.width < 760 { mobileNavigation }
                    }
                    .onChange(of: geometry.size.width >= 760) { _, wide in
                        if wide { moreOpen = false }
                    }
                    .overlay(alignment: .bottom) {
                        if moreOpen && geometry.size.width < 760 { moreMenu }
                    }
            }
        }
        .overlay(alignment: .top) { HostNoticeView() }
        .task(id: requestedSection) { await changePage(to: requestedSection) }
        .onChange(of: focusedEditor) { old, new in
            if old != nil && new == nil { draft.finishEditing() }
        }
        .onDisappear { draft.finishEditing() }
        .preferredColorScheme(preferredColorScheme)
        .environment(\.locale, activeLocale ?? .current)
        .tint(HostVisuals.brandAccent)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.36), value: appTheme)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.36), value: appearance)
        .onChange(of: scenePhase, initial: true) { _, phase in
            guard phase == .active else { draft.finishEditing(); return }
            guard !SharedHostSettings.isUITesting, activeSection.isEditor else { return }

            if !hasObservedInitialActive {
                hasObservedInitialActive = true
                guard readsClipboardOnLaunch, LaunchClipboardRead.claim() else { return }
                replaceEntireInputFromClipboard(actionName: HostLocalization.string("Read Clipboard on Launch"), automatic: true)
            } else if readsClipboardOnReturn {
                replaceEntireInputFromClipboard(actionName: HostLocalization.string("Read Clipboard on Return"), automatic: true)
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
        .focusedSceneValue(\.hostCommandContext, activeSection.isEditor ? hostCommandContext : nil)
        .onDrop(
            of: activeSection.isEditor ? [UTType.fileURL.identifier, UTType.plainText.identifier] : [],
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

    // Only changing regions fade. A new tap cancels the pending swap, including a return tap.
    private func changePage(to destination: FeatureSection) async {
        let changesPage = !activeSection.isEditor || !destination.isEditor
        let changesRestore = activeSection.hasRestore != destination.hasRestore
        if destination != activeSection {
            draft.finishEditing()
            focusedEditor = nil
            if !reduceMotion {
                withAnimation(.easeIn(duration: 0.10)) {
                    pageOpacity = changesPage ? 0 : 1
                    catalogOpacity = changesPage ? 1 : 0
                    restoreOpacity = !changesPage && changesRestore ? 0 : 1
                }
                do { try await Task.sleep(for: .milliseconds(100)) } catch { return }
            }
            guard !Task.isCancelled, requestedSection == destination else { return }
            activeSection = destination
            if !reduceMotion { await Task.yield() }
        }
        guard !Task.isCancelled else { return }
        withAnimation(reduceMotion ? nil : .easeOut(duration: 0.14)) {
            pageOpacity = 1
            catalogOpacity = 1
            restoreOpacity = 1
        }
    }

    private var mobileNavigation: some View {
        HStack(spacing: 8) {
            HStack(spacing: 2) {
                ForEach(FeatureSection.editors) { section in
                    navigationButton(section, expanded: true)
                }
                Button { toggleMore() } label: {
                    navigationLabel(HostLocalization.string("More"), symbol: "ellipsis",
                                    expanded: true, selected: !requestedSection.isEditor)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("More")
                .accessibilityIdentifier("more")
            }
            .padding(6)
            .hostGlassCard(cornerRadius: 999)
            settingsButton
        }
        .padding(.horizontal, 10)
        .padding(.bottom, 8)
        .accessibilityHidden(moreOpen)
    }

    private func toggleMore() {
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.30)) { moreOpen.toggle() }
    }

    private var moreMenu: some View {
        ZStack(alignment: .bottom) {
            Color.black.opacity(0.23).ignoresSafeArea()
                .onTapGesture { toggleMore() }
                .accessibilityHidden(true)
            HStack(spacing: 4) {
                navigationButton(.kaomoji, expanded: true)
                navigationButton(.art, expanded: true)
            }
            .frame(maxWidth: 236)
            .padding(6)
            .hostGlassCard(cornerRadius: 999)
            .padding(.bottom, 82)
            .accessibilityElement(children: .contain)
            .accessibilityAddTraits(.isModal)
            .accessibilityAction(.escape) { toggleMore() }
            .transition(reduceMotion ? .identity : .scale(scale: 0.94, anchor: .bottom).combined(with: .opacity))
            .background {
                Button("Close") { toggleMore() }.keyboardShortcut(.cancelAction)
                    .opacity(0).accessibilityHidden(true)
            }
        }
        .transition(reduceMotion ? .identity : .opacity)
    }

    private var settingsButton: some View {
        Button { isSettingsPresented = true } label: { Image(systemName: "gearshape") }
            .buttonStyle(HostGlassButtonStyle(shape: .circle))
            .accessibilityLabel("Settings").accessibilityIdentifier("settings")
    }

    private var navigationRail: some View {
        Color.clear.frame(width: 88)
            .overlay(alignment: .topLeading) {
                GeometryReader { geometry in
                    let showsBrand = geometry.size.height >= 456
                    let available = geometry.size.height - (showsBrand ? 148 : 96)
                    let height = max(44, min(60, floor(available / CGFloat(FeatureSection.allCases.count))))
                    VStack(spacing: 8) {
                        if showsBrand {
                            Text("U").font(.title.bold()).frame(height: 44)
                                .foregroundStyle(HostVisuals.brandAccent).accessibilityLabel("Unicode IME")
                        }
                        ScrollView(.vertical) {
                            VStack(spacing: 4) {
                                ForEach(FeatureSection.allCases) { section in
                                    navigationButton(section, expanded: navigationExpanded, height: height)
                                }
                            }
                        }
                        .scrollIndicators(.hidden)
                        .scrollBounceBehavior(.basedOnSize)
                        settingsButton
                    }
                    .padding(6).frame(width: navigationExpanded ? 210 : 72)
                    .hostGlassCard(cornerRadius: navigationExpanded ? 36 : 999).padding(8)
                    .onHover { navigationExpanded = $0 }
                    .animation(reduceMotion ? nil : .easeInOut(duration: 0.2), value: navigationExpanded)
                }
            }
            .zIndex(2)
    }

    private var sectionContent: some View {
        NavigationStack {
            FeatureSectionView(
                section: activeSection, draft: draft, textSelection: $textSelection,
                focusedEditor: $focusedEditor, importTextFile: { isFileImporterPresented = true },
                catalogOpacity: catalogOpacity, restoreOpacity: restoreOpacity
            )
            .toolbarBackground(.hidden)
        }
    }

    private func navigationLabel(_ title: String, symbol: String, expanded: Bool, selected: Bool, height: CGFloat = 52) -> some View {
        VStack(spacing: 3) {
            Group {
                if symbol == "|ω･)" {
                    Text(verbatim: symbol).font(.system(size: 16, weight: .semibold, design: .rounded)).offset(y: -1)
                } else {
                    Image(systemName: symbol).font(.system(size: 18, weight: .medium))
                }
            }.frame(height: 22)
            if expanded {
                Text(title).font(.caption).lineLimit(1).minimumScaleFactor(0.65)
                    .frame(maxWidth: .infinity).padding(.horizontal, 2)
            }
        }
        .frame(maxWidth: .infinity, minHeight: height)
        .foregroundStyle(selected ? HostVisuals.brandAccent : HostVisuals.ink)
        .background {
            if selected {
                Capsule().fill(HostVisuals.brandAccent.opacity(0.16))
                    .matchedGeometryEffect(id: symbol == "ellipsis" ? "selected-more" : "selected-section", in: navigationGeometry)
            }
        }
        .contentShape(Capsule())
    }

    private func navigationButton(_ section: FeatureSection, expanded: Bool, height: CGFloat = 52) -> some View {
        Button {
            if moreOpen { toggleMore() }
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.24)) { requestedSection = section }
        } label: {
            navigationLabel(section.title, symbol: section.symbolName, expanded: expanded,
                            selected: requestedSection == section, height: height)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(section.title)
        .accessibilityAddTraits(requestedSection == section ? .isSelected : [])
        .accessibilityIdentifier("section-\(section.rawValue)")
        .help(section.title)
    }

    private func copyActiveResult() {
        guard let activeResult, activeResult.canCopy else { return }
        draft.finishEditing()
        if let original = activeResult.original {
            draft.rememberStyle(activeResult.output, original: original)
        }
        HostClipboard.writeText(activeResult.output)
    }

    private func pasteAndReplaceInput() {
        replaceEntireInputFromClipboard(actionName: HostLocalization.string("Paste and Replace Input"))
    }

    private func replaceEntireInputFromClipboard(actionName: String, automatic: Bool = false) {
        guard let clipboardText = HostClipboard.readText() else { return }
        textSelection = nil
        draft.replaceText(with: clipboardText, actionName: actionName, fromClipboard: automatic)
        if !automatic { draft.finishEditing() }
    }

    private func replaceEntireInput(with text: String, actionName: String) {
        textSelection = nil
        draft.replaceText(with: text, actionName: actionName)
        draft.finishEditing()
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

enum FeatureSection: String, CaseIterable, Identifiable {
    case textStyles
    case transformations
    case encodeDecode
    case kaomoji
    case art

    static let editors: [Self] = [.textStyles, .transformations, .encodeDecode]
    var isEditor: Bool { Self.editors.contains(self) }
    var hasRestore: Bool { self == .textStyles || self == .transformations }

    var id: Self { self }

    var title: String {
        switch self {
        case .textStyles: HostLocalization.string("Text Styles")
        case .transformations: HostLocalization.string("Transformations")
        case .kaomoji: HostLocalization.string("Kaomoji")
        case .art: HostLocalization.string("ASCII Art")
        case .encodeDecode: HostLocalization.string("Encode/Decode")
        }
    }

    var symbolName: String {
        switch self {
        case .textStyles: "textformat"
        case .transformations: "wand.and.stars"
        case .kaomoji: "|ω･)"
        case .art: "photo.artframe"
        case .encodeDecode: "chevron.left.forwardslash.chevron.right"
        }
    }
}

struct SectionResult: Equatable {
    let output: String
    let canCopy: Bool
    var original: String? = nil
    var remember: Bool { original != nil }

    static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.canCopy == rhs.canCopy && lhs.output.utf8.elementsEqual(rhs.output.utf8)
            && lhs.remember == rhs.remember && (lhs.original ?? "").utf8.elementsEqual((rhs.original ?? "").utf8)
    }
}

struct SectionResultPreferenceKey: PreferenceKey {
    static let defaultValue: [FeatureSection: SectionResult] = [:]

    static func reduce(
        value: inout [FeatureSection: SectionResult],
        nextValue: () -> [FeatureSection: SectionResult]
    ) {
        value.merge(nextValue()) { _, latest in latest }
    }
}

struct InputEditorFramePreferenceKey: PreferenceKey {
    static let defaultValue: [FeatureSection: CGRect] = [:]

    static func reduce(
        value: inout [FeatureSection: CGRect],
        nextValue: () -> [FeatureSection: CGRect]
    ) {
        value.merge(nextValue()) { _, latest in latest }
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
    @AppStorage("host.readClipboardOnLaunch") private var readsClipboardOnLaunch = false
    @AppStorage("host.readClipboardOnReturn") private var readsClipboardOnReturn = false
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
                        Slider(value: Binding(get: { blurRadius }, set: { blurRadius = $0.rounded() }), in: 0...42)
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
                Section { HostCredits() }
            }
            .scrollContentBackground(.hidden)
            }
        }
        .hostGlassCard(cornerRadius: 28)
        .presentationBackground(.clear)
        .preferredColorScheme(preferredColorScheme)
        .environment(\.locale, activeLocale ?? .current)
        .tint(HostVisuals.brandAccent)
        .frame(minWidth: 290, idealWidth: 480, minHeight: 400, idealHeight: 620)
    }
}
