# Unicode IME v1 Decisions

Status: Approved on 2026-08-14

## Product decisions

1. The host supports iOS/iPadOS and macOS; the custom keyboard supports iOS/iPadOS.
2. The keyboard includes both a complete US QWERTY typing panel and a switchable utility panel.
3. Host and keyboard synchronize selected settings through an App Group. The required Full Access is used only for this shared container and explicit user-invoked Cut/Copy/Paste toolbar actions; there is no network behavior.
4. CJK text is entered with Apple's native keyboards, then transformed with Unicode IME. Custom Chinese, Japanese, and Korean composition engines are out of scope.
5. Keyboard targeting is selection → surrounding sentence → available field. Field fallback requires confirmation.
6. Sentence detection must cover European-language text, Simplified/Traditional Chinese, Japanese, Korean, and mixed text without translating or converting language variants.
7. The host uses adaptive three-section navigation: Text Styles, Transformations, and Unicode Escapes.
8. Bidirectional transformations use explicit Encode/Decode controls. Fractions, interleave, Zalgo, and fixed overlays remain one-way.
9. Implement the complete current Unicode Toys style catalog and full linked-tool options, not a curated subset. Unicode Toys is a baseline rather than a strict compatibility target; approved style improvements are recorded in `style-mapping-exceptions.md`.
10. Use modern nontransitional UTS #46/RFC 3492 IDN behavior rather than legacy Unicode Toys compatibility.
11. Backward Inverted/Reversed styles operate on complete text. They are utility actions by default, not fragile cursor-repositioning direct-entry modes.
12. Confirm only available-field fallback; selected text and a confidently detected sentence transform immediately.
13. The host style list uses the approved common-style priority order while the remaining styles retain canonical catalog order.
14. Re-tapping the selected style opens a floating row-anchored popover with scrollable full output and all result actions.
15. Style-row right-to-left swipe copies; left-to-right swipe replaces the selected range or whole input.
16. Global Undo/Redo uses always-reachable navigation-toolbar controls shared by the host sections.
17. The active section publishes its result and primary actions to one bottom floating Results surface; row-anchored and full-result popovers remain available.
18. Host UI uses adaptive system colors and materials and supports both light and dark appearances.
19. The host installs Results with `safeAreaInset(edge: .bottom)` so content is not obscured. Scroll to Bottom targets each panel's final content anchor and honors Reduce Motion; Result-specific scroll IDs are not used.
20. Host selection ranges are validated against the current draft before use. A stale range is unavailable rather than a whole-input fallback, and programmatic Replace/Clear clears selection before publishing changed text.
21. Catalog selector labels show actual characters and dotted-circle combining samples. Control and invisible format characters use `U+` labels instead of blank or layout-breaking rows. Interleave and Fixed Overlay use native `Menu` rows because `Picker` presentation restored the surrounding list to the top.
22. Transformations popovers mirror Text Styles: tapping an unselected operation selects it, while tapping the selected operation again opens a popover anchored to that row. Result-row popover presentation was rejected because focus restoration moved the list when the popover closed.
23. Before the Task 19 Glass redesign, working panels retained visible native list backgrounds and default row surfaces while the editor used a rounded system background. That presentation rationale remains historical, but its visible-background requirement is superseded by Decision 32; native list/navigation behavior itself remains.
24. Launch and return clipboard reading are separate default-on, user-configurable options. A process-wide claim permits at most one launch read, while an initial-aware scene-phase observer performs return reads only on later active transitions, avoiding a duplicate initial read. Every successful read is a normal whole-input undoable replacement rather than initial-state seeding.
25. `⌘C` and `⌘V` retain active-window scene commands for menus and unfocused routing. While a native host `TextEditor` is focused, its standard `⌘C` is intentionally not intercepted and copies selected source text. An outside tap removes editor focus without clearing a nonempty selection, after which scene-command Copy uses that selection's transformed Result; without a nonempty selection it copies the whole-input Result. Paste continues to replace the complete input through shared history. Compact tabs and regular navigation share one active-section state.
26. Plain-text drops replace input immediately through shared history. Text-file drops are metadata-checked against a configurable 1 MiB default limit and require name/size confirmation before content is read; confirmed files use Foundation automatic string-encoding detection rather than UTF-8-only decoding.
27. Clipboard and drop behavior remains local and synchronous except for bounded file reading. No clipboard content, dropped text, or file content is persisted, transmitted, fingerprinted, or hashed.
28. Editor focus is section-keyed at the root because compact tabs can retain multiple panel trees. Every genuine outside tap clears focus while leaving `TextSelection` intact, allowing a nonempty range to drive selection-scoped Copy Result only after the editor is unfocused. Editor frames and the simultaneous spatial tap gesture both use global coordinates, so native double-tap selection inside the editor is never treated as an outside tap. Parent tap-priority handling was rejected because it can intercept editor selection, and scroll-driven keyboard dismissal is disabled.
29. Favorite Text Styles are shared user settings. Host and keyboard persist the same stable style raw values in the App Group, show favorites first in established display order, and exclude them from the following Styles section. Separate star controls toggle membership without selecting the row or opening its result.
30. Host and keyboard Transformation catalogs use one exact group order: Dakuten/handakuten, Half-width Katakana, Interleave, Zalgo/fixed overlays, percent encoding, Fractions, IDN/Punycode, Braille. The host initially selects Dakuten so its selected operation remains visible in the first group.
31. The host interface supports English, Japanese, and Simplified Chinese through system language selection. No host language override is persisted, and localization does not change transformation output or keyboard behavior.
32. The Task 19 host uses native SwiftUI 26 Liquid Glass across the ambient shell, cards, and action controls, with semantic opaque card fallbacks under Reduce Transparency. Lists hide their scroll background to reveal the shared ambient composition. The host still follows system appearance and keeps `TabView`/`NavigationSplitView`; porting Web CSS gradients, breakpoints, or theme persistence was rejected.
33. Settings is a shell responsibility: one root toolbar action presents one shared sheet for setup, clipboard launch/return choices, and the import limit. Repeating Settings inside each editor was rejected.
34. Native `.fileImporter` and file drops feed the same metadata, confirmation, security-scope, byte-limit, Foundation decoding, and Undo/Redo pipeline. A separate picker decoder was rejected because it could diverge from drop behavior.
35. Every bottom Results dock keeps exactly four icon actions—Copy, Replace Input, Clear, and Show Full Result—even when an action is disabled. Every section has explicit full-result presentation; an expanded sheet or row popover shows only Copy, Replace Input, and Clear. Clear uses the approved pink tint without a destructive role so it remains visually distinct from red errors.

## Keyboard decisions

1. Recreate familiar Apple US-QWERTY geometry with public APIs and original code; do not copy artwork or use private APIs.
2. Reflect the host's `UIReturnKeyType` in the action-key label.
3. Tap action key inserts normal Return input.
4. Long-press Send inserts U+2028 LINE SEPARATOR, explicitly documented as a visual fallback rather than true Return.
5. Double-space period is optional and off by default.
6. Add macOS-style Option and Option-Shift layers on mobile after the core v1 keyboard; include dead-key composition and verify against Keyboard Viewer.
7. The persistent horizontally scrollable toolbar starts Cut, Copy, Paste, separator, Apply, Current Tool, Target, Favorites, Repeat. This exact leading order is used on iPhone; iPad displays more controls before overflow. Clipboard actions are explicit, selection-aware, local, and the only keyboard behavior beyond shared settings that uses Full Access.
8. Holding Space enters a public-API cursor mode driven by horizontal drag and `adjustTextPosition(byCharacterOffset:)`; a tap still inserts Space. Exact native wrapped-line movement and selection-trackpad behavior are not promised because the host layout and private Apple implementation are unavailable.
9. A downward swipe on the compact style strip expands a utility panel in the existing keyboard area; Current Tool is the accessible non-gesture alternative. The toolbar remains visible, and nonwrapping horizontal pages follow host order: Text Styles, Transformations, Unicode Escapes. Vertical list scrolling is direction-locked from page swipes; an upward header swipe or explicit control collapses the panel.
10. `UIInputViewController` owns one long-lived SwiftUI hosting controller. Replacing root views during document changes was rejected because it loses pager, scroll, and gesture state.
11. Repeat stores only the last successful operation descriptor. Live utility controls synchronize the current descriptor, while a selected Zalgo seed remains stable until explicit regeneration.
12. The pure sentence planner and macOS Option/dead-key tables live in `UnicodeCore`; UIKit document mutation stays in a narrow extension adapter.
13. Gesture-backed Delete, Space, and Return retain their touch gestures and expose explicit VoiceOver activation actions.

## Unicode decisions

1. Common escape forms are default; `U+` and HTML numeric entities are a selectable broad mode.
2. URL percent encoding uses UTF-8 and uppercase hexadecimal output.
3. Dakuten/handakuten is configurable by category. Default: every non-whitespace grapheme, including punctuation/symbols and emoji.
4. Half-width Katakana includes mapped punctuation and prolonged marks. All voiced output uses U+3099/U+309A, including input that originally used U+FF9E/U+FF9F.
5. Unsupported characters are preserved rather than discarded.
6. User text is not globally normalized.
7. Six-dot Braille follows a UEB-informed common-English profile: explicit capital, numeric, and grade-1 indicators; alphabetic/lower wordsigns and strong groupsigns where their context is safe; and deterministic decoding in which standalone ambiguous cells are wordsigns while attached ambiguous cells are punctuation. Unsupported text is preserved.
8. Fraction transformations accept one trimmed signed ASCII `numerator/denominator` expression. They never reduce values implicitly; numerator/denominator-only outputs use superscript/subscript forms, the composed form uses U+2044 FRACTION SLASH, and vulgar output changes only exact values with a complete precomposed Unicode scalar.
9. Task 6 preserves the linked tools' canonical interleave and combining catalogs while operating on complete extended graphemes. Interleave supports five placement/removal modes and exact custom-string removal; fixed overlays append complete scalar sequences after each grapheme. Zalgo count is exact per selected side and clamped to `0...15`; the host uses a stable seed so Result, popover, Copy, and Replace agree until explicit regeneration.

## Engineering decisions

1. Swift and SwiftUI are primary; UIKit is used only where the keyboard extension requires it.
2. Shared conversion logic lives in a first-party local `UnicodeCore` Swift package.
3. No third-party dependencies.
4. All processing is offline and synchronous.
5. No accounts, telemetry, hashing, fingerprinting, tamper protection, feature flags, migration framework, or compatibility layer.
6. Do not change signing, identifiers, capabilities, deployment versions, or platforms beyond explicitly approved values.
7. IDN conversion uses Foundation's local nontransitional host normalization/validation with a first-party RFC 3492 Punycode codec and canonical A-label round-trip checks; it performs no networking.

## Approved identifiers and capabilities

- Host identifier remains `com.kafuukion.Unicode-IME`.
- Keyboard identifier: `com.kafuukion.Unicode-IME.Keyboard`.
- App Group: `group.com.kafuukion.Unicode-IME`.
- Keyboard `RequestsOpenAccess`: enabled for shared settings and explicit Cut/Copy/Paste toolbar actions.
- visionOS: remove when introducing the keyboard target.
- Preserve current development team, automatic signing, test identifiers, and 26.5 deployment targets.
