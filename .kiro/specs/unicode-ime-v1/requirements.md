# Unicode IME v1 Requirements

Status: Approved on 2026-08-14

## Purpose

Unicode IME is a personal, offline SwiftUI app and iOS/iPadOS custom keyboard for styling and transforming Unicode text without opening a website and copy-pasting results.

## Platforms

- Host app: iOS, iPadOS, and macOS 26.5 or later.
- Custom keyboard: iOS and iPadOS 26.5 or later.
- visionOS is out of scope and will be removed when the keyboard target is introduced.
- Use Swift, SwiftUI, and native Apple frameworks. UIKit is allowed where required by the keyboard extension lifecycle.
- No third-party packages.

## Host app

The app has three adaptive sections:

1. **Text Styles** — editor, all style previews, selected/whole-text conversion, a live result in the shared bottom Results surface, Copy, Replace Input, Clear, and explicit full-result presentation.
2. **Transformations** — Braille, fractions, IDN/Punycode, interleave, Zalgo/fixed overlays, URL percent encoding, combining dakuten/handakuten, and half-width Katakana.
3. **Unicode Escapes** — common and broad Unicode escape encoding/decoding.

Use tabs/navigation on iPhone and a sidebar on iPad/macOS. Keep these native adaptive navigation structures rather than copying the Web shelf. In the host editor, transform the current selection when one exists; otherwise transform the complete editor.

Present the shared host shell with native SwiftUI Liquid Glass: a semantic ambient background, Glass cards and controls, system light/dark appearance, and an opaque semantic fallback when Reduce Transparency is enabled. Do not port Web CSS gradients, breakpoints, or theme persistence into the Apple host.

Every working section publishes its active result to a bottom floating Results surface installed with `safeAreaInset(edge: .bottom)`, so scrollable content retains space above it. The surface keeps Copy, Replace Input, Clear, and Show Full Result as one fixed four-icon action row. Show Full Result opens the section's scrollable full-result sheet or popover; an already-expanded result shows only Copy, Replace Input, and Clear rather than a disabled duplicate Show Full Result action. Clear uses the approved pink tint while error presentation remains red. Scroll to Bottom moves the active section to its final content rather than to an inline Result row. Catalog selection menus show the actual character or combining-mark sample beside its name; invisible and control characters use an explicit code-point label.

Expose one shell-level Settings action in the host toolbar and one shared Settings sheet instead of repeating Settings inside every editor. Preserve the existing system `TabView`/`NavigationSplitView` state and all App Group-backed preferences.

The host interface supports English, Japanese, and Simplified Chinese and follows the system language. It does not persist an independent language preference. Localization changes host interface text only; transformation output and custom-keyboard behavior remain unchanged.

## Host clipboard and direct import

- The input editor is presented as a native Glass card with a semantic opaque fallback; it retains native multiline editing and selection behavior without a separate outline.
- Reading clipboard text once per process launch is enabled by default and can be disabled in Settings. Reading it again whenever the app later returns to the active scene phase is a separate default-on option. Initial activation performs only the launch read, not both reads.
- Every input area provides one-click Read Clipboard. The shell toolbar provides the single Settings entry. Every successful clipboard read replaces the complete input and participates in Undo/Redo.
- `⌘V` replaces the complete input with clipboard text. While the input editor is focused, `⌘C` keeps native editor behavior and copies selected source text. Once the editor is not focused, `⌘C` copies the active section's transformed Result for a retained nonempty input selection, or the complete current Result when no nonempty selection exists. The host commands use the active window and support mobile devices with an external keyboard.
- Tapping or clicking genuinely outside the input editor removes editor focus without clearing a nonempty selection; subsequent unfocused `⌘C` therefore remains selection-scoped. Taps inside the editor never trigger dismissal, preserving native double-tap selection, and scrolling does not dismiss the editor independently.
- Dropped plain text replaces the complete input immediately. Both dropped text files and the explicit native file importer route into the same metadata, confirmation, security-scope, size-limit, Foundation automatic-encoding, and shared-history pipeline rather than maintaining separate decoding behavior.
- A candidate text file must be a regular supported text file within the configured limit and requires confirmation displaying its name and size before content is read. Oversized, unsupported, unreadable, and undecodable files leave the current input unchanged and show a concise error.
- The text-file limit defaults to 1 MiB and is configurable from 1 through 100 MiB.
- Clipboard, command-paste, dropped-text, and confirmed-file replacements all use the shared whole-input Undo/Redo history.

## Text styles

Implement all 35 styles in the current Unicode Toys catalog. Use Unicode Toys as the mapping baseline, then apply the reviewed improvements recorded in [Text Style Mapping Exceptions](style-mapping-exceptions.md): complete Fullwidth punctuation, complete printable-ASCII Tag encoding, and current Unicode-supported Subscript/Superscript forms.

- Circled, negative Circled, Fullwidth.
- Math Bold, Bold Fraktur, Bold Italic, Bold Script, Double-Struck, Monospace, Sans, Sans Bold, Sans Bold Italic, Sans Italic.
- Parenthesized, Regional Indicator, Squared, negative Squared, Tag.
- Acute, CJK+Thai, Curvy 1–3, Faux Cyrillic, Faux Ethiopic, Math Fraktur, Rock Dots, Small Caps, Stroked, Subscript, Superscript.
- Inverted, Inverted Backwards, Reversed, Reversed Backwards.

Styles replace supported ASCII characters and preserve unsupported text. Backward variants reorder complete extended graphemes. Invisible Tag output must be identified clearly.

### Style browsing and actions

The Text Styles host list begins in this exact order:

1. Sans
2. Sans Bold
3. Sans Italic
4. Sans Bold Italic
5. Math Bold
6. Bold Italic
7. Bold Script
8. Math Fraktur
9. Bold Fraktur
10. Monospace
11. Superscript
12. Subscript
13. Small Caps
14. Stroked
15. Double-Struck
16. Inverted
17. Inverted Backwards
18. Reversed
19. Reversed Backwards

All remaining styles follow in their existing canonical catalog order. Favorite styles appear first in a conditional Favorites section and are omitted from the following Styles section so no style is duplicated. Each row has a separate star control that toggles favorite status without selecting the style or opening its result.

- Favorites persist and will be shared with the keyboard through App Group settings when the extension is introduced.
- Tapping an unselected style selects it. Tapping the selected style again opens a floating, non-alert popover anchored to that row.
- The popover shows the complete result in a scrollable area and provides Copy, Replace Input, and Clear.
- A right-to-left row swipe copies that row's preview result.
- A left-to-right row swipe replaces the selected input range with that row's result, or replaces the complete input when there is no selection.
- Undo and Redo are global across host sections and remain reachable in the navigation toolbar.
- The bottom Results surface and result popovers use prominent native actions without changing Copy, Replace Input, or Clear behavior.
- The complete host interface remains readable and functional in both system light and dark appearances using adaptive system colors and materials, and Scroll to Bottom honors Reduce Motion.

## Transformations

The host list and keyboard expanded Transformations page use this exact group order:

1. Dakuten/handakuten
2. Half-width Katakana
3. Interleave
4. Zalgo and fixed overlays
5. Percent encoding
6. Fractions
7. IDN/Punycode
8. Braille

The first host operation is selected by default so the selected row remains visible at the top of the reordered list.

### Six-dot Braille

- Separate Encode and Decode actions.
- Match the documented common English rules, including capitals, numbers, punctuation, contractions, and deterministic choices for ambiguous decoding.

### Fractions

- Super/subscript fraction.
- Spaced plain-slash form.
- Numerator only.
- Denominator only.
- Vulgar fraction where a single Unicode character exists.

### IDN/Punycode

- Separate Encode and Decode actions.
- Use modern nontransitional UTS #46 processing and RFC 3492 Punycode rather than legacy permissive behavior.

### Interleave and combining effects

- Full researched Unicode Toys whitespace/dash interleave catalog and position choices.
- Configurable random Zalgo count and placement.
- Every fixed combining overlay shown by the linked Unicode Toys tool.

### URL percent encoding

- Encode non-ASCII characters as uppercase `%HH` sequences over UTF-8 bytes.
- Decode valid percent-encoded UTF-8 sequences.

### Combining dakuten and handakuten

Provide explicit actions for U+3099 and U+309A. Append the mark after each selected extended grapheme, never inside it. Category options:

- Letters, Kana, Han, and numbers.
- Punctuation and symbols (enabled by default).
- Emoji (enabled by default).
- Whitespace (disabled by default).

Default behavior therefore transforms every non-whitespace grapheme.

### Half-width Katakana

Normalize full-width and existing half-width Katakana to half-width bases while preserving unrelated text. Map defined punctuation, brackets, middle dot, small Kana, and prolonged sound mark. Voiced output must use combining U+3099/U+309A and must not emit U+FF9E/U+FF9F. The conversion must be idempotent.

Examples:

- `ガ`, `ガ`, `ｶﾞ`, `ｶ゙` → `ｶ゙` (U+FF76 U+3099)
- `パ` → `ﾊ゚`
- `ヴ` → `ｳ゙`

## Unicode escapes

Default decode support:

- `\u4F60`
- UTF-16 surrogate pairs such as `\uD83D\uDE00`
- Swift-style `\u{1F600}`

Selectable broad mode additionally supports:

- `U+4F60`
- `&#x4F60;`
- `&#20320;`

The output syntax is selectable. Invalid or incomplete sequences remain visible and produce a concise inline error.

## Custom keyboard

### Panels and layout

- Typing panel: a standard US QWERTY keyboard.
- A horizontally scrollable top toolbar initially rests at its leading edge in this exact order: Cut, Copy, Paste, separator, Apply, Current Tool, Target, Favorites, Repeat. Current Tool shows the active operation, Target shows Selection/Sentence/Field, and Repeat is disabled until an operation succeeds.
- On iPhone, Cut, Copy, and Paste are the first three controls in native iPadOS order. Cut and Copy require exposed selected text; Paste requires clipboard text. Clipboard actions remain explicit and local.
- A normal Space tap inserts a space. Holding Space enters native-like cursor mode, suppresses insertion, and converts horizontal drag distance into `UITextDocumentProxy` character offsets until release. Do not claim unavailable host layout, wrapped-line navigation, or Apple's private selection-trackpad behavior.
- The compact style list expands downward into the keyboard area by swiping its handle/strip or activating Current Tool. The toolbar remains visible while the key grid is replaced by the expanded utility panel.
- The expanded utility panel has three nonwrapping horizontal pages in host order: Text Styles, Transformations, Unicode Escapes. Predominantly horizontal gestures page; vertical gestures scroll the current catalog. An upward header swipe and an explicit control collapse it.
- Text Styles shows Favorites first, followed by the remaining approved display order without duplicates. Favorite changes synchronize with the host.
- Transformations uses the exact group order specified in the host Transformations requirements.
- Match familiar Apple keyboard geometry and behavior closely using public APIs and original implementation: row offsets, proportions, spacing, dynamic colors, Shift, Caps Lock, Delete, `123`, `#+=`, Globe, Space, and contextual Return.
- Provide iPhone portrait, iPhone landscape, and iPad geometry.
- Direct typing applies character-local styles. Backward styles are utility operations because they require complete text.

### Return behavior

Read the host's `UIReturnKeyType` and display Return, Send, Search, Go, Done, Next, Join, Continue, or the relevant supported label. Tap inserts normal Return input. Long-pressing a Send key inserts U+2028 LINE SEPARATOR as a visual line-break fallback; receiving apps may preserve, replace, reject, or render it differently.

### Optional behavior

- Contextual capitalization where practical.
- Double-space period is configurable, persisted, and off by default.
- Suppress double-space period in URL, email, and inappropriate field types.
- No autocorrection, prediction, dictation, or custom CJK composition in v1.

### Transform target order

1. Exposed selected text.
2. Sentence around the cursor.
3. Available field context if no sentence is found.

Use native sentence tokenization plus punctuation fallback for European languages, Simplified/Traditional Chinese, Japanese, Korean, and mixed text. Field fallback requires a preview and confirmation. Explain that iOS may expose only part of a field and may disallow custom keyboards in secure, phone, or app-restricted fields.

### Mobile macOS Option layer

The keyboard includes `⌥` and `⌥⇧` layers matching the macOS ABC/US baseline mappings, including dead-key composition, pending state, fallback, and cancellation. Pure table tests cover the implemented mappings; exhaustive comparison against macOS Keyboard Viewer remains a manual release check.

## Shared settings

Share through App Group UserDefaults:

- Selected style, favorite styles, and keyboard panel/layout.
- Sentence/field targeting preference.
- Escape mode/output format.
- Transformation defaults and dakuten categories.
- Double-space period, default off.

### Setup and accessibility

- The host Settings sheet explains installation, Allow Full Access, the no-networking privacy boundary, double-space behavior, and iOS host-context limitations.
- Host navigation, the bottom Results surface, dialogs, status messages, and accessibility labels are localized in English, Japanese, and Simplified Chinese and follow the system language.
- Host Scroll to Bottom behavior honors Reduce Motion without hiding Results or actions.
- Keyboard controls use adaptive system colors, Dynamic Type-compatible text, minimum 44-point utility controls, VoiceOver labels/hints/values, and explicit accessibility activation for gesture-backed Delete, Space, and Return keys.
- Delete cancels a pending dead key before deleting document text. Space emits a pending spacing accent. Unsupported dead-key composition emits the visible spacing accent followed by the mapped character.

## Approved project configuration

The user approved:

- Keyboard bundle identifier: `com.kafuukion.Unicode-IME.Keyboard`.
- App Group: `group.com.kafuukion.Unicode-IME`.
- App Group enabled for host and keyboard.
- Keyboard `RequestsOpenAccess = YES` solely for shared settings and user-invoked Cut/Copy/Paste toolbar actions.
- Removal of visionOS support.
- Preservation of existing host/test identifiers, development team, automatic signing, and deployment target versions.

Do not make other signing, identifier, capability, or deployment changes without asking.

## Privacy and exclusions

All processing is local. Do not add networking, accounts, cloud sync, analytics, telemetry, fingerprinting, tamper protection, hashing, or unrelated defensive infrastructure. Do not implement translation, language-variant conversion, CJK composition engines, Unicode Grep, or Show Character.
