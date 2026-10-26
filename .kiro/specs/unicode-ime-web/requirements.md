# Unicode IME Web Requirements

Status: Approved for implementation

## Purpose

Build a responsive web/PWA version of the Unicode IME host application that can be deployed as static files to Cloudflare Pages. The web version replaces host-app workflows on devices where the native app cannot be installed. It does not replace or emulate an iOS system keyboard.

The native Xcode project and `UnicodeCore` package remain intact.

## Local processing and privacy

- Cloudflare serves only static HTML, CSS, JavaScript, manifest, icon, and service-worker files.
- Every conversion, transformation, escape operation, preview, selection replacement, clipboard write, and file decode runs in the browser.
- Do not add Cloudflare Functions, Workers APIs, databases, accounts, analytics, telemetry, cloud synchronization, transformation endpoints, or third-party processing services.
- Source text and transformed output must not be placed in URLs, logs, analytics events, or network requests.
- Preferences may be stored in browser `localStorage`; draft text, selection, clipboard content, imported content, results, and undo history must not be persisted.
- The production application must remain functional after its static assets are loaded without making transformation-related network requests.

## Public hosting

- Produce a static `dist/` directory suitable for Cloudflare Pages.
- The production Pages site is intentionally public and does not require Cloudflare Access.
- The repository and application do not implement login, accounts, passwords, tokens, or identity allowlists.
- The first application load requires network access. Cached application assets may work offline afterward.

## Supported browsers

Target current Safari on iPhone, iPad, and macOS, current Chromium-based browsers, and current Firefox. Required platform APIs are:

- ES modules
- `Intl.Segmenter` with grapheme granularity
- `TextEncoder` and `TextDecoder`
- `localStorage`
- Clipboard APIs on HTTPS/localhost
- Drag/drop and File APIs
- Service workers for app-shell caching, offline reload after a successful load, and explicit PWA update activation

The UI must show a clear unsupported-browser message if `Intl.Segmenter` is unavailable.

## Localization

- The interface supports English (`en`), Japanese (`ja`), and Simplified Chinese (`zh-Hans`).
- When no explicit preference exists, the initial language follows the browser's preferred language.
- An explicit language choice is stored as a browser-local preference and restored on later loads.
- Localization changes interface text only; transformation inputs, outputs, identifiers, and ordering remain unchanged.

## Application sections

Keep one in-memory draft and one undo/redo history across three sections in this exact order:

1. Text Styles
2. Transformations
3. Unicode Escapes

Compact layouts use a four-item bottom shelf containing the three sections and Settings. The three section items occupy one grouped selector while Settings remains a separate fourth action. Wide layouts use a navigation rail on the leading edge, never the trailing edge, where it could be mistaken for system UI on a real device. The rail holds the brand mark, the same grouped selector upright, and Settings at its foot. With a fine pointer the rail shows only symbols at rest and widens to the full section names while the pointer or keyboard focus is in it. Touch input keeps the short labels under the symbols. Switching sections must not discard draft text, settings, history, or retained selection.

## Editor and target behavior

- Start with `Hello · 你好 · こんにちは · 안녕하세요 · 👋`.
- Use one multiline editor with a visible, monospaced input surface.
- A nonempty, current textarea selection is the transformation target; otherwise the complete draft is the target.
- Store selection as validated UTF-16 offsets because browser textarea selections and JavaScript slicing use UTF-16 indexing.
- Selection replacement changes only the selected range. Whole-input replacement changes the entire draft.
- Changing text invalidates stale retained selections.
- Result headings identify Selection or Entire Input.
- Operations are not automatically chained. Users compose operations through Replace Input.

## Text Styles

Implement 33 native styles with the exact reviewed printable-ASCII mappings from `UnicodeCore`. Fullwidth and Tag are Transformations on the web. The styles are shown in this order, as five untitled family cards:

1. Sans, Sans Bold, Sans Italic, Sans Bold Italic, Math Bold, Bold Italic, Bold Script, Math Fraktur, Bold Fraktur, Monospace
2. Superscript, Subscript
3. Small Caps, Stroked, Double-Struck, Inverted, Inverted Backwards, Reversed, Reversed Backwards
4. Circled, Negative Circled, Parenthesized, Regional Indicator, Squared, Negative Squared
5. Acute, CJK + Thai, Curvy 1–3, Faux Cyrillic, Faux Ethiopic, Rock Dots

Requirements:

- Replace supported printable ASCII scalars and preserve unsupported text exactly.
- Do not normalize style input.
- Backward variants reverse complete extended graphemes before scalar mapping.
- Favorites come first, in the order they were added, and leave their family card; a family card with no remaining styles is hidden. No style is duplicated. Stored Fullwidth or Tag favorites and selections are dropped.
- A separate star button toggles favorite status without selecting the row.
- With a hovering pointer, a style row's hover and press fill spans the full list width, star included, as transformation rows do. The star keeps its own hover disc.
- Selecting a row updates the live result in the bottom Results dock; activating the selected row again opens the full-result dialog.

## Transformations

Use this exact group order:

1. Dakuten and handakuten
2. Full-width and half-width: Half-width, Full-width, Hiragana, Katakana
3. Interleave
4. Zalgo and fixed overlays
5. Percent encoding
6. Fractions
7. IDN/Punycode
8. Six-dot Braille
9. Tag characters: Tag (Invisible)

### Dakuten and handakuten

- Append U+3099 or U+309A after complete graphemes.
- Preserve the four native categories: letters/Kana/Han/numbers, punctuation/symbols, emoji, whitespace.
- Defaults enable every category except whitespace.

### Full-width and half-width

- Width pairs are the Unicode `<narrow>`/`<wide>` compatibility mappings: ASCII and the ideographic space, the full-width signs, Japanese punctuation and Katakana, Hangul compatibility jamo, and the half-width arrows and shapes.
- A voicing mark (half-width ﾞﾟ, spacing ゛゜ or combining U+3099/U+309A) that follows a half-width Katakana letter belongs to that letter and travels as the combining mark. A spacing or half-width mark anywhere else stands alone, and the standalone forms pair ﾞﾟ with ゛゜.
- Half-width converts every scalar that has a half-width form, including Katakana. A voiced Katakana letter becomes its half-width base plus combining U+3099/U+309A, never U+FF9E/U+FF9F, and any voicing mark after a half-width letter becomes the combining mark. A standalone ゛゜ becomes ﾞﾟ. Hiragana has no half-width form and is left unchanged; use Katakana and then Half-width. The result is idempotent.
- Full-width is the reverse. A half-width letter followed by a voicing mark composes to the precomposed letter wherever Unicode has one and keeps the combining mark otherwise. A standalone ﾞﾟ becomes ゛゜.
- Hiragana converts every Katakana, full- or half-width, to Hiragana and leaves everything else unchanged, standalone voicing marks included. ヷ–ヺ become わゐゑを plus a combining dakuten.
- Katakana converts every Hiragana to full-width Katakana and leaves everything else unchanged.

### Tag characters

- Tag (Invisible) maps printable ASCII to the tag scalars U+E0020–U+E007E and leaves other text visible and unchanged.
- The result labels invisible output with its tag-scalar count.

### Interleave

- Include the complete native whitespace/dash catalog and custom text.
- Support Between All, Replace Whitespace, Word Boundaries, Replace Hyphen-Minus, and Remove Existing.
- Process complete graphemes and preserve catalog order and labels.

### Combining effects

- Include every native fixed-overlay sequence.
- Zalgo supports 0–15 marks, Above/Below/Both placement, and optional whitespace skipping.
- A generated Zalgo preview remains stable for preview, Copy, Replace, and dialog display until Regenerate is explicitly activated.

### Percent encoding

- Preserve ASCII exactly.
- Encode every byte of non-ASCII UTF-8 as uppercase `%HH`.
- Decode embedded `%HH` runs as strict UTF-8.
- Malformed triplets or invalid UTF-8 preserve the source result and show an actionable error.

### Fractions

Support Super/Subscript, Plain Slash, Numerator, Denominator, and Vulgar outputs for one signed ASCII `numerator/denominator` expression. Do not reduce values. Invalid or unavailable values remain unchanged.

### IDN/Punycode

- Encode complete domains using nontransitional UTS #46 behavior plus validated canonical RFC 3492 A-labels.
- Decode validated A-labels with the first-party Punycode implementation.
- Preserve one trailing root dot and equivalent Unicode dot mapping.
- Enforce label/domain limits and reject URL components, empty labels, malformed A-labels, and noncanonical forms.
- Keep errors local and visible without replacing the draft.

### Six-dot Braille

Port the native deterministic common-English encoder and decoder, including capitals, numbers, punctuation, alphabetic wordsigns, lower wordsigns, strong contractions, ambiguous standalone-cell rules, and unsupported-text preservation.

## Unicode Escapes

- Encode every Unicode scalar as UTF-16, Swift `\u{...}`, `U+`, HTML hexadecimal, or HTML decimal.
- Default to Encode and UTF-16.
- Common decode recognizes UTF-16/backslash and Swift forms.
- Broad decode additionally recognizes `U+` and HTML numeric forms.
- Correctly combine valid UTF-16 surrogate pairs.
- Preserve invalid/incomplete fragments and list issues in encounter order.
- Escape issues do not disable Copy or Replace because invalid source remains visible.

## Results and actions

Every section publishes its active result and four actions to one fixed bottom Results dock:

- A live Selection or Entire Input result
- Copy
- Replace Input
- Clear
- Show Full Result

The four Results actions form one compact icon row at phone and wider layouts. Undo, Redo, and Scroll to Bottom remain outside the dock in a page-top icon toolbar so history navigation does not increase the dock height. Every icon-only control retains a localized accessible name and matching tooltip.

The dock remains visible while section content scrolls, and the page reserves enough bottom space so the dock does not obscure the final controls or content. Scroll to Bottom moves the active section to its final content rather than locating an inline Result row.

Copy and Replace are disabled for empty results. Hard transformation errors additionally disable Copy and Replace in both the dock and full-result dialog. Clear is disabled when the draft is empty. Actions must remain visible and keyboard accessible; swipe gestures may be enhancements but never the only action.

## Favorites and preferences

Persist only these browser-local preferences:

- Selected style and ordered favorite style IDs
- Selected escape format and decode mode
- Interleave character, custom value, and position
- Zalgo count, placement, and whitespace setting, but not the current seed
- Selected fixed overlay
- Dakuten category toggles
- File-size limit
- Explicit display language
- Theme choice: System, Light, or Dark
- Whether automatic PWA update checks are enabled; the default is enabled

Conversion defaults match the native host. When no explicit display-language preference exists, language follows the browser preference. When Theme is System, appearance follows `prefers-color-scheme`. Storage is per browser profile and origin; no native App Group or cross-device synchronization is claimed.

## Clipboard and files

- Clipboard reads occur only through an explicit Read Clipboard action or a user paste event.
- Copy occurs only through explicit Copy or the normal copy event.
- Do not claim automatic clipboard reads on launch or return; browsers do not reliably permit them.
- Command/Ctrl-C preserves native source-selection copy while the editor is focused. Otherwise it copies the active result when possible.
- Command/Ctrl-V or a paste event replaces the complete draft and enters shared undo history.
- Provide paste and drag/drop import. Do not present a formal file-picker control.
- Validate a dropped file's size before reading and request confirmation showing file name and size.
- Support UTF-8 and BOM-declared UTF-16LE/UTF-16BE text. Other encodings show a clear error and leave the draft unchanged.
- The file limit defaults to 1 MiB and is configurable from 1 through 100 MiB.

## Undo and redo

- Maintain one application-owned history shared across all sections.
- Typing, Replace, Clear, clipboard paste/read, dropped text, and confirmed file import participate.
- Keep Undo/Redo in the normal-flow page-top icon toolbar, outside the Results dock.
- Support Command/Ctrl-Z and Shift-Command/Ctrl-Z.
- Programmatic changes must not depend on inconsistent native textarea undo behavior.

## PWA, visual presentation, and accessibility

- Provide a web app manifest, installable display mode, application icon, and service-worker app-shell caching. The manifest's theme and background colours are the default design's Light canvas, `#fff8f0`.
- Use `#35c7c3` as the shared accent for coordinated System, Light, and Dark themes. Clear uses magenta while error text remains danger red.
- Apply the progressive Liquid Glass treatment across shell panels, navigation, Settings, Results, dialogs/notices, editor controls, and actionable buttons rather than limiting it to the Results dock. Preserve readable opaque fallbacks when backdrop filtering is unsupported, reduced transparency is requested, or forced colors are active.
- A theme switch made while the app is showing morphs the live palette, so every glass surface keeps blurring the real content beneath it for the whole switch. Snapshot cross-fades such as the View Transition API are not used for themes. Startup, restores and reduced motion switch instantly.
- Automatic update checks run at registration and when the app returns online or visible when enabled. Settings also exposes a manual check.
- Every production build injects a deployment-specific version into the service-worker script and cache namespace. A changed deployment must therefore produce a byte-different worker even when only HTML, CSS, or application modules changed.
- Service-worker registration bypasses the HTTP cache for update checks. A detected worker still waits for explicit Update Now activation; version discovery must not reload or replace the current draft by itself.
- A newly installed service worker remains waiting and produces an explicit Update Now/Later notice. Only Update Now sends `SKIP_WAITING`; reload occurs on `controllerchange`, so a background check never replaces the current draft by itself.
- The service worker caches same-origin static assets only and implements no transformation endpoint.
- Use semantic navigation, headings, lists, fieldsets, textarea, buttons, dialogs, and live status regions.
- Maintain visible focus indicators and at least 44×44 CSS-pixel utility targets.
- Support large text, reduced motion, reduced transparency, and forced colors without hiding Results or actions. Desktop browser zoom remains supported; compact touch gesture zoom follows the explicit mobile-shell rule below.
- Explicitly label invisible/control catalog values and combining marks.

## Explicit limitations and exclusions

- The web app cannot register as an iOS keyboard, inspect text in other apps, expose a Globe key, or share App Group settings.
- Users transfer text to other apps through explicit copy/paste.
- No translation, language-variant conversion, CJK composition engine, Unicode Grep, Show Character, user accounts, network sync, server processing, or collaboration is included.
- Rendering differences caused by platform fonts are not conversion failures; textual labels and copy must remain available.

## Compact mobile interaction refinements

- On compact iPhone layouts, the Results dock must derive its bottom offset from the rendered navigation shelf, safe-area inset, and current visual viewport so the two floating surfaces never overlap.
- The compact shelf keeps a standard floating Glass silhouette: one consistent shelf height, an inset selected-section bubble, and a separate circular Settings action.
- Settings must visibly animate into view. Full Result uses a slightly longer entrance and exit than the previous baseline without feeling delayed.
- The Results dock entrance animation runs only on initial presentation. Style selection, section changes, option changes, theme changes, and localization changes update its contents without replaying that entrance.
- A selected transformation's localized Options label and all of its controls belong inside one option panel with stable internal spacing. Checked marks use a darker accent-derived color in Light mode and a brighter accent-derived color in Dark mode.
- Returning an installed iPhone PWA to the foreground must re-synchronize fixed controls with the current visual viewport. The navigation shelf and page-top Undo/Redo/Scroll controls must not disappear or drift.
- Compact touch layouts intentionally disable pinch and double-tap page zoom so the installed app shell remains stable. Large text, system accessibility settings, and desktop browser zoom remain supported.
- Navigation is the top interactive layer. It remains visible and usable while Full Result and/or Settings are open, including repeat-tap Scroll to Top, section switching, and opening Settings. Settings visually covers Full Result while preserving it underneath; closing Settings reveals the same still-open Full Result.

## Acceptance criteria

- A production static build can be deployed directly to Cloudflare Pages.
- Production code contains no transformation-related `fetch`, XHR, WebSocket, Worker API, or third-party endpoint.
- Representative parity tests cover every transformation family and all 33 style tables.
- Type checking and tests pass.
- The production app works at phone and desktop widths and retains one draft/history across sections.
- Browser storage contains preferences only, including language, theme, and automatic-update choices.
- The interface is complete in English, Japanese, and Simplified Chinese; explicit web language selection persists locally.
- Compact layout exposes Styles, Transformations, Escapes, and Settings in one four-item shelf; all layouts expose the fixed four-action Results dock and explicit full-result presentation.
- Current Safari, Chromium-based browsers, and Firefox support the bottom Results dock; Firefox 153 completed the recorded real-browser and offline-service-worker smoke check.
- The native Xcode project continues to build independently of the web target.

- Compact iPhone rubber-band overscroll must not change the bottom inset of the navigation shelf or Results dock; negative visual-viewport top offsets are not bottom occlusion.
- While Settings is open, tapping any section control closes Settings and performs its normal action, including repeat-tap Scroll to Top. Tapping Settings again also closes it.
- Theme-switcher labels remain in the foreground above the animated selection bubble.
- The compact selected-section bubble is optically centered with a slight upward adjustment.
- Catalog section headings do not display entry-count badges.
- Transformation Options retain their current panel design but sit slightly lower within the selected entry for optical vertical centering.

## iPhone dark-mode resume frame

- When iOS relaunches the installed PWA, the manifest's startup surface is the default design's Light canvas, `#fff8f0`. This replaces the earlier dark manifest fallback: with Snow Miku as the default, the user chose its Light canvas, accepting a brief cream surface before a saved Dark or Liquid Glass page renders.
- Before the external stylesheet loads, an inline critical background must match the saved Light/Dark choice, with the system color scheme as the fallback.
- The critical background changes presentation only; it must not delay startup, alter preferences, or add a runtime/network dependency.

## App-theme-aware iPhone status bar

- The iPhone status-bar background must follow the resolved in-app theme, including an explicit Light or Dark choice that differs from the device theme and System mode changes while the app is open.
- Startup theme restoration must set the status-bar color before external CSS loads; runtime theme changes must update it in the same state transition as the document palette.
- Under the non-translucent status-bar mode, the top of the page background must begin with the same canvas color and blend smoothly into the ambient gradient so no black, white, or mismatched-color seam appears at the status-bar boundary.
- Preserve automatic light/dark status-bar icon contrast. Do not use `black-translucent` or place content under the status bar for this milestone.

## Snow Miku design

- Settings offers a Design choice, Liquid Glass or Snow Miku, separate from System/Light/Dark. Snow Miku is the default and provides both Light and Dark, and the choice persists with the other preferences. Japanese and Simplified Chinese both name it 「雪ミク」.
- Snow Miku uses the skin's ice-glass palette: `#258CA8` (Light) and `#C0F1FD` (Dark) replace `#35c7c3`, Clear takes the rose pink, and the canvas is `#FFF8F0` / `#22232E`. Theme switches still morph the live page, and the opaque fallbacks still apply.
- Patterns and balloons are SVG and CSS that render as the skin's 1.6.5 PNGs do. Card balloons sit on the editor, the Results dock and the list cards, not on every row.
- The design's scenery and art download the first time it is shown and are cached from then on; they are not part of the precached app shell.
- The public site carries no character art and no sweet balloons. Without them it has no stage, and balloons and ornaments are scattered over the whole window at every width. A separate local build adds both; it is never committed or deployed. In the local build the character keeps the window's height and is right-aligned whenever the window is wide enough to hold her, and shrinks only as far as she must to stay whole. As she shrinks she fades behind the blurred cards by the same measure, so her size and her fade change together and continuously, with no width at which she switches.
- Each launch or reload scatters the balloons to new random positions over the whole window in both editions, behind the list and the cards as well as beside them. The layout is made once per launch: a resize only scales the scenery with the window and lays nothing out again. The local character's balloons do not cover her.
- Forced colors hides the scenery and card balloons.
