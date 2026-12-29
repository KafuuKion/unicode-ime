import SwiftUI
import UnicodeCore

// The extension holds only the active browser's index. Serialize loads so rapid
// reopening cannot create several simultaneous copies of the dictionary.
private actor KeyboardKaomojiLoader {
    static let shared = KeyboardKaomojiLoader()

    func open() throws -> KaomojiLibrary {
        try Task.checkCancellation()
        return try KaomojiLibrary()
    }

    func layout(_ request: FaceRequest, in library: KaomojiLibrary) throws -> KeyboardFaceLayout {
        try Task.checkCancellation()
        let filter = request.filter
        let selection = library.selection(
            query: request.query, group: filter.group, topic: filter.topic,
            kind: filter.kind, favorites: request.favorites
        )
        try Task.checkCancellation()
        let layout = KaomojiLayout(matches: selection.matches, library: library, width: request.width, compact: true)
        return KeyboardFaceLayout(selection: selection, grid: layout)
    }
}

private nonisolated struct FaceRequest: Hashable, Sendable {
    let width: Int
    let query: String
    let filter: KeyboardKaomojiFilter
    let favorites: Set<Int>?
}

private nonisolated struct KeyboardFaceLayout: Sendable {
    let selection: KaomojiSelection
    let grid: KaomojiLayout
}

struct KeyboardKaomojiPanel: View {
    @ObservedObject var state: KeyboardState
    @Environment(\.locale) private var locale
    @AppStorage private var storedFavorites: String
    @State private var library: KaomojiLibrary?
    @State private var failed = false
    @State private var retry = false
    private var filter: KeyboardKaomojiFilter { state.kaomojiFilter }
    @State private var query = ""
    @State private var layout: KeyboardFaceLayout?
    @State private var displayed: FaceRequest?

    init(state: KeyboardState) {
        self.state = state
        _storedFavorites = AppStorage(
            wrappedValue: "", KaomojiFavorites.key,
            store: state.hasFullAccess ? SharedKeyboardDefaults.store : .standard
        )
    }

    var body: some View {
        VStack(spacing: 4) {
            toolbar
            if let library {
                filters
                GeometryReader { geometry in
                    let favorites = KaomojiFavorites.decode(storedFavorites)
                    let request = FaceRequest(
                        width: Int(geometry.size.width), query: query,
                        filter: filter, favorites: filter.onlyFavorites ? favorites : nil
                    )
                    Group {
                        if let layout, displayed == request {
                            if layout.selection.matches.isEmpty {
                                emptyState(noFavorites: filter.onlyFavorites && favorites.isEmpty)
                            } else {
                                KeyboardFaceGrid(
                                    library: library, layout: layout.grid,
                                    matches: layout.selection.matches, favorites: favorites,
                                    bookmark: request.query.isEmpty ? state.kaomojiBookmark(for: request.filter) : 0,
                                    remember: { first in
                                        if request.query.isEmpty { state.rememberKaomojiPosition(first, for: request.filter) }
                                    },
                                    insert: state.insertKaomoji, toggle: toggleFavorite
                                )
                                .id(request)
                            }
                        } else {
                            ProgressView()
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .task(id: request) {
                        guard let next = try? await KeyboardKaomojiLoader.shared.layout(request, in: library),
                              !Task.isCancelled else { return }
                        layout = next
                        displayed = request
                    }
                }
            } else if failed {
                VStack {
                    Text("Couldn’t load the kaomoji library.")
                    Button("Retry") { retry.toggle() }.frame(minHeight: 44)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ProgressView("Loading kaomoji…")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .font(.caption)
        .padding(.horizontal, 6)
        .padding(.top, 2)
        .task(id: retry) {
            failed = false
            do {
                let loaded = try await KeyboardKaomojiLoader.shared.open()
                guard !Task.isCancelled else { return }
                library = loaded
            } catch {
                if !Task.isCancelled { failed = true }
            }
        }
    }

    private var toolbar: some View {
        HStack(spacing: 4) {
            Button(action: state.closeKaomoji) {
                Image(systemName: "chevron.backward").frame(width: 44, height: 44)
            }
            .accessibilityLabel("Back")
            .keyboardGlass(cornerRadius: 22)
            Picker("Kaomoji", selection: $state.kaomojiFilter.kind) {
                Text("All").tag(KaomojiKind.all)
                Text("Single").tag(KaomojiKind.single)
                Text("Multiline").tag(KaomojiKind.multi)
            }
            .pickerStyle(.segmented)
            Button { state.kaomojiFilter.onlyFavorites.toggle() } label: {
                Image(systemName: filter.onlyFavorites ? "star.fill" : "star")
                    .frame(width: 44, height: 44)
            }
            .keyboardGlass(cornerRadius: 22, selected: filter.onlyFavorites)
            .accessibilityLabel("Favorites")
            .accessibilityAddTraits(filter.onlyFavorites ? .isSelected : [])
        }
    }

    private var filters: some View {
        let topics = layout?.selection.availableTopics ?? []
        let groups = Set(topics.map(\.group))
        let selected = library?.topics.first { $0.id == filter.topic }
        return HStack(spacing: 4) {
            Menu {
                Button("All") { choose(nil) }
                ForEach(KaomojiGroup.allCases.filter(groups.contains), id: \.self) { item in
                    Button(item.name(locale: locale)) { choose(item) }
                }
            } label: {
                menuLabel(filter.group?.name(locale: locale) ?? KeyboardText.string("Categories"))
            }
            .keyboardGlass(cornerRadius: 22, selected: filter.group != nil)
            if let group = filter.group {
                Menu {
                    Button("All") { choose(group) }
                    ForEach(topics.filter { $0.group == group }) { item in
                        Button(item.name(locale: locale)) { choose(group, topic: item.id) }
                    }
                } label: {
                    menuLabel(selected?.name(locale: locale) ?? KeyboardText.string("Topics"))
                }
                .keyboardGlass(cornerRadius: 22, selected: filter.topic != nil)
            }
            Button {
                // A custom keyboard has no second system keyboard for a search field.
                // Only use an explicit selection on tap and discard it with this view.
                query = query.isEmpty ? (state.proxy.selectedText ?? "").trimmingCharacters(in: .whitespacesAndNewlines) : ""
            } label: {
                HStack(spacing: 3) {
                    Image(systemName: query.isEmpty ? "magnifyingglass" : "xmark")
                    if filter.group == nil {
                        Text(verbatim: query.isEmpty ? KeyboardText.string("Search selection") : query)
                            .lineLimit(1)
                    }
                }
                .padding(.horizontal, 6)
                .frame(minWidth: 44, minHeight: 44)
            }
            .keyboardGlass(cornerRadius: 22, selected: !query.isEmpty)
            .accessibilityLabel(KeyboardText.string(query.isEmpty ? "Search selection" : "Clear search"))
            .disabled(query.isEmpty && !state.hasSelection)
            if state.showsGlobe {
                Button(action: state.advanceToNextInputMode) {
                    Image(systemName: "globe").frame(width: 44, height: 44)
                }
                .accessibilityLabel("Next keyboard")
            }
        }
    }

    private func choose(_ group: KaomojiGroup?, topic: String? = nil) {
        var next = filter
        next.group = group
        next.topic = topic
        state.kaomojiFilter = next
    }

    private func menuLabel(_ text: String) -> some View {
        HStack(spacing: 4) {
            Text(verbatim: text).lineLimit(1).minimumScaleFactor(0.75)
            Image(systemName: "chevron.down").font(.caption2)
        }
        .padding(.horizontal, 6)
        .frame(maxWidth: .infinity, minHeight: 44)
    }

    private func emptyState(noFavorites: Bool) -> some View {
        VStack {
            Text(LocalizedStringKey(noFavorites ? "Select a star to save a kaomoji" : "No matching kaomoji"))
            Button("Reset filters") {
                state.kaomojiFilter = KeyboardKaomojiFilter()
                query = ""
            }
            .frame(minHeight: 44)
        }
    }

    private func toggleFavorite(_ id: Int) {
        var ids = KaomojiFavorites.decode(storedFavorites)
        if ids.remove(id) == nil { ids.insert(id) }
        storedFavorites = KaomojiFavorites.encode(ids)
    }
}

private struct KeyboardFaceGrid: View {
    let library: KaomojiLibrary
    let layout: KaomojiLayout
    let matches: [KaomojiMatch]
    let favorites: Set<Int>
    let bookmark: Int
    let remember: (Int) -> Void
    let insert: (String) -> Void
    let toggle: (Int) -> Void
    @Environment(\.keyboardAppearance) private var appearance
    @Environment(\.colorScheme) private var scheme
    @Environment(\.locale) private var locale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    @State private var position = ScrollPosition(edge: .top)
    @State private var window = Window()
    @State private var draggedRow: Double?

    private nonisolated struct Window: Equatable {
        var first = 0
        var last = 5
        var atTop = true
        var atBottom = false
        var viewport: CGFloat = 0
    }

    var body: some View {
        let rows = layout.rows
        let start = max(0, window.first - 3)
        let end = min(rows.count, window.last + 4)
        VStack(spacing: 0) {
            ScrollView(.vertical) {
                // The fixed extent leaves the scrollbar and jump positions stable.
                // Keep just a few extra rows mounted for quick direction changes.
                Color.clear
                    .frame(height: CGFloat(layout.height))
                    .overlay(alignment: .top) {
                        VStack(spacing: CGFloat(layout.gap)) {
                            ForEach(start..<end, id: \.self) { index in
                                let row = rows[index]
                                HStack(spacing: CGFloat(layout.gap)) {
                                    ForEach(row.items, id: \.self) { item in
                                        face(matches[item])
                                    }
                                }
                                .frame(height: CGFloat(row.height))
                            }
                        }
                        .offset(y: CGFloat(rows[start].top))
                    }
            }
            .scrollIndicators(.hidden)
            .scrollEdgeEffectHidden(true)
            .scrollPosition($position)
            .onAppear {
                if bookmark > 0 {
                    let index = layout.row(containing: min(bookmark, matches.count - 1))
                    position.scrollTo(y: CGFloat(rows[index].top))
                }
            }
            .onScrollGeometryChange(for: Window.self) { geometry in
                let y = max(0, geometry.contentOffset.y + geometry.contentInsets.top)
                let height = geometry.containerSize.height
                return Window(
                    first: layout.row(atY: Int(y)), last: layout.row(atY: Int(y + height)),
                    atTop: y <= 0, atBottom: y + height >= CGFloat(layout.height) - 1,
                    viewport: height
                )
            } action: { _, next in
                window = next
                remember(rows[next.first].items.lowerBound)
            }
            .mask {
                let depth = reduceTransparency || contrast == .increased ? 0 : min(18, window.viewport / 5)
                VStack(spacing: 0) {
                    LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom)
                        .frame(height: window.atTop ? 0 : depth)
                    Color.black
                    LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom)
                        .frame(height: window.atBottom ? 0 : depth)
                }
                .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: window.atTop)
                .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: window.atBottom)
            }
            .accessibilityLabel("Kaomoji")
            progress
        }
    }

    private func face(_ match: KaomojiMatch) -> some View {
        let text = library.text(for: match.id)
        let saved = favorites.contains(match.id)
        return HStack(spacing: 0) {
            Button { insert(text) } label: {
                Text(verbatim: text)
                    .font(.system(size: 16))
                    .lineLimit(library.lineCount(for: match.id))
                    .minimumScaleFactor(0.25)
                    .padding(.leading, 6)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .contentShape(Rectangle())
            }
            .accessibilityHint("Insert kaomoji")
            .accessibilityValue(match.topic.name(locale: locale))
            Button { toggle(match.id) } label: {
                Image(systemName: saved ? "star.fill" : "star")
                    .font(.body)
                    .foregroundStyle(saved ? KeyboardPalette.pink(appearance: appearance, dark: scheme == .dark) : Color.secondary)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel(KeyboardText.format(saved ? "Remove %@ from favorites" : "Add %@ to favorites", text))
        }
        .buttonStyle(.plain)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .keyboardGlass(cornerRadius: 15)
    }

    private var progress: some View {
        let maxY = max(0, CGFloat(layout.height) - window.viewport)
        let last = layout.row(atY: Int(max(0, maxY - 1))) + 1
        let current = layout.rows[window.first].items.lowerBound + 1
        let total = matches.count
        return HStack(spacing: 6) {
            Text(verbatim: "\(current) / \(total)")
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                .frame(width: 100)
            Slider(value: Binding(
                get: { draggedRow ?? Double(window.atBottom ? last : min(window.first, last)) },
                set: { row in
                    draggedRow = row
                    position.scrollTo(y: Int(row) >= last ? maxY : CGFloat(layout.rows[Int(row)].top))
                }
            ), in: 0...Double(last), step: 1) { dragging in
                if !dragging { draggedRow = nil }
            }
            .disabled(maxY == 0)
            .accessibilityLabel("Jump to position")
            .accessibilityValue(Text(verbatim: "\(current) / \(total)"))
            Button { position.scrollTo(edge: .top) } label: {
                Image(systemName: "arrow.up.to.line").frame(width: 44, height: 44)
            }
            .accessibilityLabel("Back to top")
            .disabled(window.atTop)
        }
        .frame(height: 44)
    }
}
