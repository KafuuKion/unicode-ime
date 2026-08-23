# Unicode IME v1 Design

Status: Approved on 2026-08-14

## Architecture

```mermaid
flowchart TD
    Host[SwiftUI host app] --> Core[Local UnicodeCore package]
    Keyboard[UIInputViewController] --> KeyboardUI[Hosted SwiftUI keyboard]
    KeyboardUI --> Core
    Host --> Settings[App Group UserDefaults]
    KeyboardUI --> Settings
    KeyboardUI --> Traits[Keyboard and Return traits]
    KeyboardUI --> Planner[Selection / sentence / field planner]
    Planner --> Tokenizer[NLTokenizer]
    Planner --> Proxy[UITextDocumentProxy]
    OptionLayer[Post-core-v1 Option composition] --> KeyboardUI
```

## Modules

### UnicodeCore

A first-party local Swift package shared by the app and keyboard. It contains no UI and no external dependencies.

Responsibilities:

- `TextStyle` catalog and ASCII mapping tables.
- Transformation descriptors and dispatcher.
- Braille and fraction mappings.
- Interleave and combining-effect catalogs.
- UTF-8 percent encoding.
- Unicode escape parser and formatter.
- RFC 3492 Punycode and modern IDN processing.
- Dakuten/handakuten grapheme classification.
- Half-width Katakana normalization.
- Sentence-range and replacement planning.
- Typed, user-facing conversion errors.

Task 1 begins with a public identity transformation so package linkage and multilingual text preservation are proven before conversion features are added.

### Host app

One SwiftUI source set supports iPhone, iPad, and macOS:

- Compact iPhone: `TabView` with one navigation stack per feature section.
- Regular-width iPad and macOS: `NavigationSplitView` sidebar with the same destinations.
- Reusable editor shell provides native multiline input while each panel publishes its active derived result and actions to a bottom floating Results surface.
- Text Styles uses a native `List` so every preview row supports platform swipe actions.
- A host display order prioritizes common styles without changing `UnicodeCore`'s canonical catalog order. Favorite raw values persist in the App Group store; a conditional leading Favorites section and the following filtered Styles section derive from that set, so rows are never duplicated. Each row uses sibling selection and star buttons, preserving selection/repeat-tap semantics while favorite toggles remain independent; whole-row swipe actions continue to Copy and Replace. Tapping the selected style again opens a row-anchored popover that remains a popover in compact width, scrolls the full result independently, and reuses Copy, Replace Input, and Clear.
- One per-window `UndoManager` is shared across all sections. Native editor typing and programmatic Replace/Clear operations participate in the same Undo/Redo history; controls remain in the navigation toolbar.
- Each panel installs its Results surface with `safeAreaInset(edge: .bottom)`, which reserves content space on iOS, iPadOS, and macOS. Scroll to Bottom increments a request token and the active panel scrolls to its final bottom anchor; Result-specific IDs are no longer part of navigation.
- The active host style, favorite styles, escape mode/format, transformation defaults, and dakuten categories persist in the App Group store shared with the keyboard. Host clipboard/import options remain in ordinary host-only `UserDefaults`.
- Host UI localization is supplied for English, Japanese, and Simplified Chinese through system language resolution. No host language override is stored in the App Group or ordinary `UserDefaults`, and keyboard behavior is not changed by this milestone.
- Text-selection ranges are validated against the current draft before slicing or replacement. Stale and multiple selections are shown as unavailable rather than falling back to whole-input replacement, and selection is cleared before programmatic text publication.
- Catalog selection controls include the actual visible character or a dotted-circle combining sample; controls and invisible format characters use explicit `U+` labels. Interleave and Fixed Overlay use native `Menu` rows rather than `Picker` rows so presentation does not restore the surrounding list to the top.
- Working host panels sit above `HostAmbientBackground` and hide list scroll backgrounds so the shell reads as one native Glass composition. Editor and content cards use `.glassEffect(.regular, in:)`; result actions use `.buttonStyle(.glass)`. `HostVisuals` supplies the `#35c7c3` brand accent and approved pink Clear tint. When Reduce Transparency is enabled, cards use opaque semantic platform colors and borders instead. The host follows system light/dark appearance and does not add a separate theme preference.
- Each window retains its own draft, selection, and UndoManager. A process-wide claim permits at most one launch clipboard read; an initial-aware `scenePhase` observer treats the first active phase as launch and later active transitions as returns, avoiding a duplicate initial read. Enabled launch and return reads are whole-input replacements registered in that window's undo history.
- The root owns a section-keyed `@FocusState` because compact tabs may retain multiple panel trees. Editors publish global frames, and a simultaneous global `SpatialTapGesture` first excludes taps inside the focused editor, then clears focus for every genuine outside tap without clearing `TextSelection`. A nonempty range therefore remains available after focus leaves, while `.scrollDismissesKeyboard(.never)` prevents scrolling from bypassing the explicit outside-tap rule.
- Panels publish selection-aware results through a section-keyed SwiftUI preference. The root tracks one active section for compact tabs and regular navigation, then exposes the active result and whole-input paste closure as a focused scene value.
- The app scene replaces standard pasteboard commands with `⌘C` Copy Result and `⌘V` Paste and Replace Input for menu and unfocused routing. A focused native `TextEditor` is not intercepted, so its standard `⌘C` copies selected source text. After an outside tap removes focus but preserves the selection binding, the scene command copies that range's transformed Result; without a nonempty selection it copies the whole-input Result, including with mobile external keyboards.
- Host-wide drop handling prioritizes file URLs over plain text. Plain text replaces through Undo immediately. Both file drops and `.fileImporter` call the same import coordinator: regular text type, known size, and configured byte limit are checked before confirmation; only a confirmed in-limit file is security-scope accessed and decoded with Foundation's automatic `String.Encoding` detection.
- One root toolbar Settings action presents the shared host Settings sheet. It stores separate default-on launch-read and return-read options plus a 1–100 MiB file limit in ordinary `UserDefaults`; the default limit is 1 MiB. Per-editor repeated Settings buttons are not used.
- Transformations uses a native `List` ordered as Dakuten/handakuten, Half-width Katakana, Interleave, Zalgo/fixed overlays, percent encoding, Fractions, IDN/Punycode, then Braille. Complete section blocks move together so conditional controls remain with their operations; Dakuten is the initial selection at the top. The panel retains explicit Braille and IDN Encode/Decode choices, all five fraction formats, the complete interleave catalog and five placement modes, stable seeded Zalgo, fixed overlays, URL percent conversion, persisted dakuten/handakuten categories, selection-aware live output, typed inline errors, and shared result/history actions. Tapping an unselected operation selects it; tapping the selected operation again opens its row-anchored result popover.
- Unicode Escapes is a working selection-aware panel with explicit Encode/Decode, selectable output syntax, common/broad decode mode, preserved invalid fragments, inline issues, a full-result presentation, and the same bottom Results publication and actions.

The bottom Results surface owns adaptive result text and a fixed four-icon row for Copy, Replace Input, Clear, and Show Full Result. Long output scrolls inside the pane, while `safeAreaInset` keeps the final list content reachable. Every section exposes explicit full-result presentation; once expanded, the sheet or row-anchored popover shows Copy, Replace Input, and Clear without a redundant disabled Show Full Result action.

Native Liquid Glass is presentation only: Clear is pink, errors remain red, and `HostResultActionRow` centralizes enabled state, accessibility labels, tooltips, and identifiers. Scroll to Bottom suppresses its nonessential animation when Reduce Motion is enabled. These presentation changes do not alter the derived operation result, `UnicodeCore`, keyboard behavior, App Group settings, selection targeting, clipboard routing, or Undo/Redo.

### Keyboard extension

The extension begins at `UIInputViewController` and hosts SwiftUI. A narrow UIKit adapter wraps public `UITextDocumentProxy` operations. Pure layout, state, transformation, and replacement planning stay outside the controller so they can be tested without launching the extension.

The key-area layout is data-driven, with separate geometry models for phone portrait, phone landscape, and iPad. Native traits determine keyboard type and contextual Return label.

A horizontally scrollable toolbar remains above typing and utility content. Its leading initial order is Cut, Copy, Paste, separator, Apply, Current Tool, Target, Favorites, Repeat. The clipboard controls use exposed selected text and the general pasteboard only on explicit user action; Apply resolves the current target, Current Tool opens its catalog, Target reports Selection/Sentence/Field, Favorites opens favorite styles, and Repeat re-resolves the target with the last successful operation.

Space uses a sequenced hold-and-drag gesture: taps insert a space, while a hold suppresses insertion and enters cursor mode. Accumulated horizontal drag crosses character-width thresholds and calls `adjustTextPosition(byCharacterOffset:)`; release clears cursor state. This intentionally does not attempt private native trackpad behavior, visual wrapped-line navigation, or selection extension unavailable through `UITextDocumentProxy`.

The compact style strip and Current Tool action expand the utility panel downward into the existing keyboard footprint while retaining the toolbar. Expanded content is a direction-locked, nonwrapping horizontal pager ordered Text Styles, Transformations, Unicode Escapes, with an independently vertical-scrolling catalog per page. Text Styles derives a leading Favorites group and a nonduplicate remaining catalog from shared favorite raw values. Transformations uses the same exact group order as the host. An upward header swipe or explicit control collapses back to typing, retaining the active page and tool.

## Text processing principles

- Preserve input unless a chosen transformation explicitly changes it.
- Iterate by extended grapheme for user-visible per-character operations.
- Use Unicode scalars where an encoding or standard is scalar-based.
- Do not globally normalize user text.
- Apply normalization only where a transformation requires it, such as IDN processing or Katakana decomposition.
- Leave unsupported characters unchanged.
- Keep transformation work synchronous and local; expected inputs are editor/keyboard-sized text.

## Keyboard replacement planning

1. If `selectedText` is available, replace it directly.
2. Otherwise combine available context around the cursor and identify the current sentence with `NLTokenizer(unit: .sentence)`.
3. Use explicit punctuation fallback for supported European/CJK/Korean text when native tokenization does not return a usable sentence.
4. If no sentence exists, prepare a replacement for available field context and require confirmation.
5. If context is absent or insufficient, do nothing and explain the limitation.

The keyboard cannot select text itself or force a host to expose a complete field.

## Persistence

Host and keyboard use `UserDefaults(suiteName: "group.com.kafuukion.Unicode-IME")` for explicitly shared preferences. Host clipboard launch/return behavior and import size remain in ordinary host-only `UserDefaults`. Typed document content is never stored.

## Error handling

Use small typed errors with localized descriptions for invalid escape/IDN/encoded input. Preserve invalid source text in the editor. Keyboard limitations are shown as brief status messages; no retry loops or defensive infrastructure are required.

## Testing strategy

- Swift Testing in `UnicodeCoreTests` for all pure transformations and planners.
- Host unit/UI tests only for host-specific state and navigation.
- Keyboard layout/state tests through pure models and a fake document proxy.
- Manual extension smoke tests for system installation, host-app interaction, and OS-controlled restrictions.
- Every implementation task includes a demoable increment and exact Xcode steps.

## Keyboard implementation validation

- `UnicodeCore` has focused Swift Testing coverage for selection precedence, European/CJK/Japanese/Korean/mixed and unfinished sentence targeting, confirmed field fallback, Option/Option-Shift mappings, and canonical dead-key fallback.
- The host scheme builds for phone-family and iPad-family simulators with the compiled keyboard embedded, and for macOS without the iOS-only extension.
- Plist/entitlement syntax and extension build settings were inspected. Provisioning-portal App Group registration and physical-device installation, secure-field restrictions, rotation, Full Access, VoiceOver navigation, host clipboard behavior, and final Keyboard Viewer comparison remain device/operator smoke checks.

## Current Task 1 design

- `UnicodeTransformer.identity(_:)` returns a String unchanged.
- The package test uses multilingual Latin, Han, Japanese, Korean, combining marks, emoji, and a line separator to verify exact preservation.
- `ContentView` owns a shared draft string and uses the identity API in the editor/result shell, proving the host links the package.
- All three feature destinations are navigable. Only Text Styles shows the working identity preview; Transformation and Escape destinations clearly state that their engines arrive in later tasks.

## References

- [Apple custom keyboard guide](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/CustomKeyboard.html)
- [UITextDocumentProxy](https://developer.apple.com/documentation/uikit/uitextdocumentproxy)
- [UIReturnKeyType](https://developer.apple.com/documentation/uikit/uireturnkeytype)
- [NLTokenizer](https://developer.apple.com/documentation/naturallanguage/nltokenizer)
- [Unicode Toys](https://qaz.wtf/u/)
- [Unicode IDNA Compatibility Processing](https://www.unicode.org/reports/tr46/)
- [RFC 3492 Punycode](https://www.rfc-editor.org/rfc/rfc3492)
- [RFC 3986 percent encoding](https://www.rfc-editor.org/rfc/rfc3986)
- [Apple dead-key entry](https://support.apple.com/guide/mac-help/enter-characters-with-accent-marks-mh27474/mac)
- [Keyshorts MacBook keyboard reference](https://keyshorts.com/blogs/blog/41999105-the-ultimate-guide-to-macbook-keyboard)

External source content is summarized and rephrased for licensing compliance.
