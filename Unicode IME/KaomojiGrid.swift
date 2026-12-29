import SwiftUI
import UnicodeCore

private nonisolated struct KaomojiWindow: Equatable {
    let first: Int
    let last: Int
    let maximum: Int
    let fadeTop: Bool
    let fadeBottom: Bool

    init(layout: KaomojiLayout, y: CGFloat, height: CGFloat) {
        let bottom = max(0, CGFloat(layout.height) - height)
        let top = max(0, min(y, bottom))
        first = layout.row(atY: Int(top + 12))
        last = max(first, layout.row(atY: Int(top + height - 16)))
        maximum = bottom > 0 ? layout.row(atY: Int(bottom - 1)) + 1 : 0
        fadeTop = top > 0
        fadeBottom = top < bottom
    }

    func buffered(_ count: Int) -> Range<Int> {
        let buffer = min(8, max(2, last - first + 1))
        return max(0, first - buffer)..<min(count, last + buffer + 1)
    }
}

struct KaomojiGrid: View {
    let library: KaomojiLibrary
    let matches: [KaomojiMatch]
    let layout: KaomojiLayout
    let favorites: Set<Int>
    let bookmark: Int
    let remember: (Int) -> Void
    let toggle: (Int) -> Void
    let choose: (KaomojiTopic) -> Void

    @Environment(\.locale) private var locale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorSchemeContrast) private var contrast
    @State private var scroll = ScrollPosition(edge: .top)
    @State private var window: KaomojiWindow?
    @State private var typingNumber = false
    @State private var number = ""
    @State private var highlight: Int?
    @State private var draggedRow: Double?
    @FocusState private var editingNumber: Bool
    private var t: KaomojiLabels { KaomojiLabels(locale: locale) }

    var body: some View {
        VStack(spacing: 6) {
            GeometryReader { geometry in
                let visible = window ?? KaomojiWindow(layout: layout, y: 0, height: geometry.size.height)
                let rows = visible.buffered(layout.rows.count)
                ScrollView {
                    // One fixed canvas prevents delayed row measurement from moving a long-distance jump.
                    Color.clear
                        .frame(height: CGFloat(layout.height))
                        .overlay(alignment: .top) {
                            VStack(spacing: CGFloat(layout.gap)) {
                                ForEach(rows, id: \.self) { index in
                                    row(layout.rows[index])
                                }
                            }
                            .offset(y: CGFloat(layout.rows[rows.lowerBound].top))
                        }
                }
                .scrollIndicators(.hidden)
                .scrollEdgeEffectHidden(true)
                .scrollDismissesKeyboard(.interactively)
                .scrollPosition($scroll)
                .onScrollGeometryChange(for: KaomojiWindow.self) { geometry in
                    KaomojiWindow(
                        layout: layout, y: geometry.contentOffset.y + geometry.contentInsets.top,
                        height: geometry.containerSize.height
                    )
                } action: { _, next in
                    window = next
                    remember(layout.rows[next.first].items.lowerBound)
                }
                .mask { edges(visible, height: geometry.size.height) }
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("kaomoji-grid")
                .onAppear {
                    if bookmark > 0 { jump(to: min(bookmark, matches.count - 1)) }
                }
            }
            footer(window ?? KaomojiWindow(layout: layout, y: 0, height: 0))
        }
        .task(id: highlight) {
            guard highlight != nil else { return }
            try? await Task.sleep(for: .milliseconds(1800))
            if !Task.isCancelled { highlight = nil }
        }
    }

    private func row(_ row: KaomojiLayout.Row) -> some View {
        HStack(spacing: CGFloat(layout.gap)) {
            ForEach(row.items, id: \.self) { index in
                let match = matches[index]
                KaomojiCard(
                    match: match, text: library.text(for: match.id),
                    lines: library.lineCount(for: match.id), saved: favorites.contains(match.id),
                    toggle: { toggle(match.id) }, choose: { choose(match.topic) }
                )
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .hostGlassCard()
                .overlay {
                    if highlight == index {
                        RoundedRectangle(cornerRadius: 24, style: .continuous)
                            .strokeBorder(HostVisuals.brandAccent, lineWidth: 2)
                            .allowsHitTesting(false)
                    }
                }
            }
        }
        .frame(height: CGFloat(row.height))
    }

    private func edges(_ visible: KaomojiWindow, height: CGFloat) -> some View {
        let depth = (reduceTransparency || contrast == .increased) ? 0 : min(32, height / 5)
        let motion: Animation? = reduceMotion ? nil : .easeOut(duration: 0.12)
        return VStack(spacing: 0) {
            LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom)
                .frame(height: visible.fadeTop ? depth : 0)
                .animation(motion, value: visible.fadeTop)
            Color.black
            LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom)
                .frame(height: visible.fadeBottom ? depth : 0)
                .animation(motion, value: visible.fadeBottom)
        }
    }

    private func footer(_ visible: KaomojiWindow) -> some View {
        let first = layout.rows[visible.first].items.lowerBound + 1
        let last = layout.rows[visible.last].items.upperBound
        let totalText = matches.count.formatted(.number.locale(locale))
        let firstText = first.formatted(.number.locale(locale))
        let lastText = last.formatted(.number.locale(locale))
        let rangeText = first == last ? firstText : firstText + "-" + lastText
        let position = rangeText + " / " + totalText
        let title = t("按序号跳转", "番号で移動", "Go to number")
        return HStack(spacing: 10) {
            Button {
                number = String(first)
                typingNumber = true
            } label: {
                ViewThatFits(in: .horizontal) {
                    counter(totalText + "-" + totalText + " / " + totalText, position)
                    counter(totalText + " / " + totalText, firstText + " / " + totalText)
                }
                .font(.footnote.monospacedDigit())
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(title)
            .accessibilityValue(position)
            .accessibilityIdentifier("kaomoji-number")
            .help(title)
            .popover(isPresented: $typingNumber) {
                jumpForm(title)
                    .presentationCompactAdaptation(.popover)
            }
            Slider(value: Binding(
                get: { min(Double(visible.maximum), draggedRow ?? Double(visible.fadeBottom ? visible.first : visible.maximum)) },
                set: { next in
                    let row = min(visible.maximum, max(0, Int(next.rounded())))
                    draggedRow = Double(row)
                    if row == visible.maximum { scroll.scrollTo(edge: .bottom) }
                    else { scroll.scrollTo(y: CGFloat(layout.rows[row].top)) }
                }
            ), in: 0...Double(max(1, visible.maximum)), onEditingChanged: { dragging in
                if !dragging { draggedRow = nil }
            })
            .frame(minWidth: 78, maxWidth: .infinity)
            .disabled(visible.maximum == 0)
            .accessibilityLabel(t("拖动定位", "表示位置を移動", "Jump to position"))
            .accessibilityValue(position)
            .accessibilityIdentifier("kaomoji-progress")
            Button { jump(to: 0) } label: { Image(systemName: "arrow.up.to.line") }
                .buttonStyle(HostGlassButtonStyle(shape: .circle))
                .accessibilityLabel(t("回到开头", "先頭に戻る", "Back to top"))
                .accessibilityIdentifier("kaomoji-top")
        }
        .padding(.leading, 13).padding(.trailing, 4).padding(.vertical, 4)
        .hostGlassCard(cornerRadius: 26)
    }

    // Reserve the widest digit range so scrolling cannot move the slider under the pointer.
    private func counter(_ widest: String, _ value: String) -> some View {
        Text(widest).fixedSize().hidden().overlay { Text(value).fixedSize() }
    }

    private var target: Int? {
        guard let value = Int(number), value > 0, value <= matches.count else { return nil }
        return value - 1
    }

    private func jumpForm(_ title: String) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).font(.headline)
            HStack {
                TextField(title, text: $number)
                    .textFieldStyle(.roundedBorder)
                    #if os(iOS)
                    .keyboardType(.numberPad)
                    #endif
                    .frame(width: 85)
                    .focused($editingNumber)
                    .onSubmit(submit)
                Text("/ " + matches.count.formatted(.number.locale(locale)))
                Button(t("跳转", "移動", "Go"), action: submit)
                    .buttonStyle(HostGlassButtonStyle(shape: .capsule)).disabled(target == nil)
            }
        }
        .padding(16)
        .onAppear { editingNumber = true }
    }

    private func submit() {
        guard let target else { return }
        typingNumber = false
        jump(to: target)
        highlight = target
    }

    private func jump(to index: Int) {
        draggedRow = nil
        let row = layout.rows[layout.row(containing: index)]
        scroll.scrollTo(y: CGFloat(row.top))
    }
}

private struct KaomojiCard: View {
    let match: KaomojiMatch
    let text: String
    let lines: Int
    let saved: Bool
    let toggle: () -> Void
    let choose: () -> Void
    @Environment(\.locale) private var locale
    private var t: KaomojiLabels { KaomojiLabels(locale: locale) }

    var body: some View {
        VStack(spacing: 0) {
            Button { HostClipboard.writeText(text) } label: {
                Text(verbatim: text)
                    .font(lines > 1 ? .system(size: 16, design: .monospaced) : .system(size: 20, weight: .medium))
                    .lineLimit(lines)
                    .minimumScaleFactor(0.12)
                    .allowsTightening(false)
                    .multilineTextAlignment(.leading)
                    .padding(.horizontal, 8)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel(t("复制", "コピー", "Copy") + " " + text)
            .accessibilityIdentifier("kaomoji-copy-\(match.id)")
            HStack(spacing: 0) {
                Button(action: choose) {
                    Text(match.topic.name(locale: locale))
                        .font(.caption).lineLimit(1).minimumScaleFactor(0.75)
                        .foregroundStyle(HostVisuals.brandAccent)
                        .padding(.leading, 14)
                        .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .help(match.topic.group.name(locale: locale) + " / " + match.topic.name(locale: locale))
                Button(action: toggle) {
                    Image(systemName: saved ? "star.fill" : "star")
                        .foregroundStyle(saved ? HostVisuals.pink : HostVisuals.ink.opacity(0.65))
                        .frame(width: 44, height: 40)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel((saved
                    ? t("取消收藏", "お気に入りから削除", "Remove from favorites")
                    : t("加入收藏", "お気に入りに追加", "Add to favorites")) + " " + text)
                .accessibilityAddTraits(saved ? .isSelected : [])
                .accessibilityIdentifier("kaomoji-star-\(match.id)")
            }
        }
        .buttonStyle(.plain)
    }
}
