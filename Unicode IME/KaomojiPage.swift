import SwiftUI
import UnicodeCore

private nonisolated struct KaomojiFilter: Hashable, Sendable {
    var query = ""
    var group: KaomojiGroup?
    var topic: String?
    var kind = KaomojiKind.all
    var onlySaved = false
}

private nonisolated struct KaomojiRequest: Equatable, Sendable {
    let filter: KaomojiFilter
    let width: Int
    let favorites: Set<Int>?
}

private nonisolated struct KaomojiResults: Sendable {
    let id = UUID()
    let request: KaomojiRequest
    let library: KaomojiLibrary
    let selection: KaomojiSelection
    let layout: KaomojiLayout
}

private actor KaomojiLoader {
    private var library: KaomojiLibrary?

    func load(_ request: KaomojiRequest, previous: KaomojiResults?) throws -> KaomojiResults {
        try Task.checkCancellation()
        let catalog = try library ?? KaomojiLibrary()
        library = catalog
        try Task.checkCancellation()
        let filter = request.filter
        let selection: KaomojiSelection
        if let previous, previous.request.filter == filter, previous.request.favorites == request.favorites {
            selection = previous.selection
        } else {
            selection = catalog.selection(
                query: filter.query, group: filter.group, topic: filter.topic,
                kind: filter.kind, favorites: request.favorites
            )
        }
        try Task.checkCancellation()
        let layout = KaomojiLayout(matches: selection.matches, library: catalog, width: request.width)
        return KaomojiResults(request: request, library: catalog, selection: selection, layout: layout)
    }
}

@Observable
final class KaomojiSession {
    fileprivate var filter = KaomojiFilter()
    fileprivate var results: KaomojiResults?
    fileprivate var failed = false
    private let loader = KaomojiLoader()
    @ObservationIgnored private var bookmarks: [KaomojiFilter: Int] = [:]

    fileprivate func bookmark(_ filter: KaomojiFilter) -> Int { bookmarks[filter] ?? 0 }

    fileprivate func remember(_ position: Int, for filter: KaomojiFilter) {
        if position == 0 {
            bookmarks[filter] = nil
        } else {
            if bookmarks.count >= 80, bookmarks[filter] == nil, let key = bookmarks.keys.first {
                bookmarks[key] = nil
            }
            bookmarks[filter] = position
        }
    }

    fileprivate func update(_ request: KaomojiRequest) async {
        guard request.width > 0, results?.request != request else { return }
        failed = false
        do {
            if let results, results.request.filter.query != request.filter.query {
                try await Task.sleep(for: .milliseconds(55))
            }
            let next = try await loader.load(request, previous: results)
            try Task.checkCancellation()
            results = next
        } catch {
            if !Task.isCancelled { failed = true }
        }
    }

    fileprivate func choose(_ group: KaomojiGroup?, _ topic: KaomojiTopic? = nil) {
        filter.group = group
        filter.topic = topic?.id
    }
}

nonisolated struct KaomojiLabels {
    let locale: Locale

    func callAsFunction(_ zh: String, _ ja: String, _ en: String) -> String {
        switch locale.identifier.prefix(2) {
        case "zh": zh
        case "ja": ja
        default: en
        }
    }

    func kind(_ value: KaomojiKind) -> String {
        switch value {
        case .all: self("全部", "すべて", "All")
        case .single: self("单行", "1行", "Single")
        case .multi: self("多行", "複数行", "Multiline")
        }
    }

    var categories: String { self("分类", "カテゴリ", "Categories") }
    var favorites: String { self("收藏", "お気に入り", "Favorites") }
    var close: String { self("关闭", "閉じる", "Close") }
}

struct KaomojiPage: View {
    @Bindable var session: KaomojiSession
    @Environment(\.locale) private var locale
    @AppStorage(KaomojiFavorites.key, store: SharedHostSettings.store) private var storedFavorites = ""
    @State private var showingDirectory = false
    @FocusState private var editing: Bool
    private var t: KaomojiLabels { KaomojiLabels(locale: locale) }

    var body: some View {
        GeometryReader { geometry in
            let favorites = KaomojiFavorites.decode(storedFavorites)
            let request = KaomojiRequest(
                filter: session.filter, width: Int(geometry.size.width),
                favorites: session.filter.onlySaved ? favorites : nil
            )
            VStack(spacing: geometry.size.height < 320 ? 5 : 10) {
                toolbar(size: geometry.size)
                if session.failed {
                    VStack {
                        Text(t("无法打开颜文字词库", "顔文字データを開けません", "Couldn’t open the kaomoji library"))
                        Button(t("重试", "再試行", "Retry")) { Task { await session.update(request) } }
                            .buttonStyle(HostGlassButtonStyle(shape: .capsule))
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else if let results = session.results {
                    if results.selection.matches.isEmpty {
                        empty(noFavorites: session.filter.onlySaved && favorites.isEmpty)
                    } else {
                        KaomojiGrid(
                            library: results.library, matches: results.selection.matches,
                            layout: results.layout, favorites: favorites,
                            bookmark: session.bookmark(results.request.filter),
                            remember: { session.remember($0, for: results.request.filter) },
                            toggle: toggleFavorite,
                            choose: { topic in
                                editing = false
                                session.choose(topic.group, topic)
                            }
                        )
                        .id(results.id)
                        .allowsHitTesting(results.request.filter == request.filter)
                        .accessibilityHidden(results.request.filter != request.filter)
                    }
                } else {
                    ProgressView(t("正在载入颜文字", "顔文字を読み込み中", "Loading kaomoji"))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .task(id: request) { await session.update(request) }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .frame(maxWidth: 1000, maxHeight: .infinity)
        .frame(maxWidth: .infinity)
        .sheet(isPresented: $showingDirectory) {
            KaomojiDirectory(
                group: session.filter.group, selected: session.filter.topic,
                topics: session.results?.selection.availableTopics ?? [],
                choose: session.choose
            )
        }
    }

    @ViewBuilder
    private func toolbar(size: CGSize) -> some View {
        let wide = size.width >= 570
        let compact = size.height < 300
        HStack(spacing: 8) {
            searchField
            if wide {
                kinds.frame(width: 263)
            } else if compact {
                Menu {
                    Picker(t("行数", "行数", "Lines"), selection: $session.filter.kind) {
                        ForEach(KaomojiKind.allCases, id: \.self) { kind in
                            Text(t.kind(kind)).tag(kind)
                        }
                    }
                } label: {
                    Image(systemName: "line.3.horizontal.decrease.circle").frame(width: 40, height: 44)
                }
                .menuStyle(.button).buttonStyle(.plain)
                .accessibilityLabel(t.kind(session.filter.kind))
            }
            if compact { directoryButton }
            Button {
                editing = false
                session.filter.onlySaved.toggle()
            } label: {
                Image(systemName: session.filter.onlySaved ? "star.fill" : "star")
            }
            .buttonStyle(HostGlassButtonStyle(shape: .circle, tint: session.filter.onlySaved ? HostVisuals.pink : nil))
            .accessibilityLabel(t.favorites)
            .accessibilityAddTraits(session.filter.onlySaved ? .isSelected : [])
            .accessibilityIdentifier("kaomoji-favorites")
            .help(t.favorites)
        }
        if !compact {
            HStack(spacing: 8) {
                directoryButton
                if wide { chips } else { kinds }
            }
            if !wide && size.height >= 405 { chips }
        }
    }

    private var searchField: some View {
        HStack(spacing: 6) {
            Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
            TextField(t("搜索", "検索", "Search") + " (中文 / 日本語 / EN)", text: $session.filter.query)
                .textFieldStyle(.plain)
                .autocorrectionDisabled()
                #if os(iOS)
                .textInputAutocapitalization(.never)
                #endif
                .submitLabel(.search)
                .focused($editing)
                .onSubmit { editing = false }
                .accessibilityLabel(t("搜索颜文字", "顔文字を検索", "Search kaomoji"))
                .accessibilityIdentifier("kaomoji-search")
            if !session.filter.query.isEmpty {
                Button { session.filter.query = "" } label: {
                    Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
                        .frame(width: 32, height: 40).contentShape(Rectangle())
                }
                .buttonStyle(.plain).accessibilityLabel(t("清空", "クリア", "Clear"))
            }
        }
        .padding(.leading, 14).padding(.trailing, 8).frame(height: 44)
        .hostGlassCard(cornerRadius: 22, blurScale: 0.6)
    }

    private var kinds: some View {
        HostSegmentedControl(values: KaomojiKind.allCases, selection: $session.filter.kind, label: t.kind)
            .accessibilityIdentifier("kaomoji-kind")
    }

    private var directoryButton: some View {
        Button {
            editing = false
            showingDirectory = true
        } label: {
            Image(systemName: session.filter.group == nil ? "square.grid.2x2" : "square.grid.2x2.fill")
        }
        .buttonStyle(HostGlassButtonStyle(shape: .circle))
        .accessibilityLabel(t.categories)
        .accessibilityIdentifier("kaomoji-categories")
        .help(t.categories)
    }

    private var chips: some View {
        let available = session.results?.selection.availableTopics ?? []
        return ScrollView(.horizontal) {
            LazyHStack(spacing: 8) {
                if let group = session.filter.group {
                    chip(group.name(locale: locale), selected: true) { session.choose(nil) }
                    if let topic = session.results?.library.topics.first(where: { $0.id == session.filter.topic }) {
                        chip(topic.name(locale: locale), selected: true) { session.choose(group) }
                    } else {
                        ForEach(available.filter { $0.group == group }) { item in
                            chip(item.name(locale: locale)) { session.choose(group, item) }
                        }
                    }
                } else {
                    ForEach(KaomojiGroup.allCases.filter { group in available.contains { $0.group == group } }, id: \.self) { group in
                        chip(group.name(locale: locale)) { session.choose(group) }
                    }
                }
            }
        }
        .scrollIndicators(.hidden)
        .frame(height: 44)
        .id(session.filter.group?.rawValue ?? "all")
    }

    private func chip(_ text: String, selected: Bool = false, action: @escaping () -> Void) -> some View {
        Button {
            editing = false
            action()
        } label: {
            HStack(spacing: 6) {
                Text(text).font(.callout).lineLimit(1)
                if selected { Image(systemName: "xmark").font(.caption.bold()) }
            }
        }
        .buttonStyle(HostGlassButtonStyle(shape: .capsule, tint: selected ? HostVisuals.pink : nil))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func toggleFavorite(_ id: Int) {
        var saved = KaomojiFavorites.decode(storedFavorites)
        if !saved.insert(id).inserted { saved.remove(id) }
        storedFavorites = KaomojiFavorites.encode(saved)
    }

    private func empty(noFavorites: Bool) -> some View {
        VStack(spacing: 10) {
            Text(verbatim: "(・_・?)").font(.title)
            Text(noFavorites
                 ? t("点星标收藏喜欢的颜文字", "星を押してお気に入りに追加", "Select a star to save a kaomoji")
                 : t("没有匹配的颜文字", "一致する顔文字がありません", "No matching kaomoji"))
            Button(t("清除筛选", "絞り込みを解除", "Reset filters")) {
                editing = false
                session.filter = KaomojiFilter()
            }
            .buttonStyle(HostGlassButtonStyle(shape: .capsule))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

private struct KaomojiDirectory: View {
    @State var group: KaomojiGroup?
    let selected: String?
    let topics: [KaomojiTopic]
    let choose: (KaomojiGroup?, KaomojiTopic?) -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.locale) private var locale
    private var t: KaomojiLabels { KaomojiLabels(locale: locale) }

    var body: some View {
        VStack(spacing: 12) {
            HStack {
                if group != nil {
                    Button { group = nil } label: { Image(systemName: "chevron.left") }
                        .buttonStyle(HostGlassButtonStyle(shape: .circle)).accessibilityLabel(t.categories)
                }
                Text(group?.name(locale: locale) ?? t.categories).font(.title3.bold())
                Spacer()
                Button { dismiss() } label: { Image(systemName: "xmark") }
                    .buttonStyle(HostGlassButtonStyle(shape: .circle)).accessibilityLabel(t.close)
            }
            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 128), spacing: 10)], spacing: 10) {
                    Button {
                        choose(group, nil)
                        dismiss()
                    } label: {
                        Text(t.kind(.all)).frame(maxWidth: .infinity)
                    }
                    if let group {
                        ForEach(topics.filter { $0.group == group }.sorted {
                            $0.name(locale: locale).compare($1.name(locale: locale), locale: locale) == .orderedAscending
                        }) { item in
                            Button {
                                choose(group, item)
                                dismiss()
                            } label: {
                                Text(item.name(locale: locale)).frame(maxWidth: .infinity)
                            }
                            .accessibilityAddTraits(item.id == selected ? .isSelected : [])
                        }
                    } else {
                        ForEach(KaomojiGroup.allCases.filter { g in topics.contains { $0.group == g } }, id: \.self) { item in
                            Button { group = item } label: {
                                Text(item.name(locale: locale)).frame(maxWidth: .infinity)
                            }
                        }
                    }
                }
                .buttonStyle(HostGlassButtonStyle(shape: .capsule))
            }
            .id(group)
        }
        .padding(18)
        #if os(macOS)
        .frame(minWidth: 440, idealWidth: 550, minHeight: 340, idealHeight: 520)
        #endif
    }
}
