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

## Hosting and private access

- Produce a static `dist/` directory suitable for Cloudflare Pages.
- Cloudflare Access is the deployment-layer access control for the owner and approved friends. The repository does not implement its own login system.
- Access policies and approved email addresses are configured in Cloudflare, not embedded in source.
- A hidden `pages.dev` URL alone is not treated as access control.
- Authentication and the first application load require network access. Cached application assets may work offline afterward, but offline access through Cloudflare Access is not guaranteed.

## Supported browsers

Target current Safari on iPhone, iPad, and macOS, current Chromium-based browsers, and current Firefox. Required platform APIs are:

- ES modules
- `Intl.Segmenter` with grapheme granularity
- `TextEncoder` and `TextDecoder`
- `localStorage`
- Clipboard APIs on HTTPS/localhost
- File picker and drag/drop APIs
- Service workers for app-shell caching and offline reload after a successful load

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

Compact layouts use a three-item tab bar. Wide layouts use a persistent sidebar and detail area. Switching sections must not discard draft text, settings, history, or retained selection.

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

Implement all 35 native styles with the exact reviewed printable-ASCII mappings from `UnicodeCore`:

- Circled, Negative Circled, Fullwidth
- Math Bold, Bold Fraktur, Bold Italic, Bold Script, Double-Struck, Monospace, Sans, Sans Bold, Sans Bold Italic, Sans Italic
- Parenthesized, Regional Indicator, Squared, Negative Squared, Tag
- Acute, CJK + Thai, Curvy 1–3, Faux Cyrillic, Faux Ethiopic, Math Fraktur, Rock Dots, Small Caps, Stroked, Subscript, Superscript
- Inverted, Inverted Backwards, Reversed, Reversed Backwards

Requirements:

- Replace supported printable ASCII scalars and preserve unsupported text exactly.
- Do not normalize style input.
- Backward variants reverse complete extended graphemes before scalar mapping.
- Tag maps printable ASCII to tag scalars and labels invisible output with a scalar count.
- Use the approved host priority order, with Favorites first and no duplicated styles.
- A separate star button toggles favorite status without selecting the row.
- Selecting a row updates the live result in the bottom Results dock; activating the selected row again opens the full-result dialog.

## Transformations

Use this exact group order:

1. Dakuten and handakuten
2. Half-width Katakana
3. Interleave
4. Zalgo and fixed overlays
5. Percent encoding
6. Fractions
7. IDN/Punycode
8. Six-dot Braille

### Dakuten and handakuten

- Append U+3099 or U+309A after complete graphemes.
- Preserve the four native categories: letters/Kana/Han/numbers, punctuation/symbols, emoji, whitespace.
- Defaults enable every category except whitespace.

### Half-width Katakana

- Port the explicit native mapping table.
- Use per-grapheme canonical decomposition only when every decomposed scalar is supported.
- Emit half-width bases plus combining U+3099/U+309A, never U+FF9E/U+FF9F.
- Preserve unrelated text and remain idempotent.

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
- A full-result dialog or selected-row repeat activation

The four Results actions form one compact icon row at phone and wider layouts. Undo, Redo, and Scroll to Bottom remain outside the dock in a page-top icon toolbar so history navigation does not increase the dock height. Every icon-only control retains a localized accessible name and matching tooltip.

The dock remains visible while section content scrolls, and the page reserves enough bottom space so the dock does not obscure the final controls or content. Scroll to Bottom moves the active section to its final content rather than locating an inline Result row.

Copy and Replace are disabled for empty results. Hard transformation errors additionally disable Copy and Replace. Actions must remain visible and keyboard accessible; swipe gestures may be enhancements but never the only action.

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

Conversion defaults match the native host. When no explicit display-language preference exists, language follows the browser preference. Storage is per browser profile and origin; no native App Group or cross-device synchronization is claimed.

## Clipboard and files

- Clipboard reads occur only through an explicit Read Clipboard action or a user paste event.
- Copy occurs only through explicit Copy or the normal copy event.
- Do not claim automatic clipboard reads on launch or return; browsers do not reliably permit them.
- Command/Ctrl-C preserves native source-selection copy while the editor is focused. Otherwise it copies the active result when possible.
- Command/Ctrl-V or a paste event replaces the complete draft and enters shared undo history.
- Provide both drag/drop and a file picker.
- Validate file size before reading and request confirmation showing file name and size.
- Support UTF-8 and BOM-declared UTF-16LE/UTF-16BE text. Other encodings show a clear error and leave the draft unchanged.
- The file limit defaults to 1 MiB and is configurable from 1 through 100 MiB.

## Undo and redo

- Maintain one application-owned history shared across all sections.
- Typing, Replace, Clear, clipboard paste/read, dropped text, and confirmed file import participate.
- Keep Undo/Redo in the normal-flow page-top icon toolbar, outside the Results dock.
- Support Command/Ctrl-Z and Shift-Command/Ctrl-Z.
- Programmatic changes must not depend on inconsistent native textarea undo behavior.

## PWA and accessibility

- Provide a web app manifest, installable display mode, application icon, `#39c5bb` theme color, and service-worker app-shell caching.
- Use `#39c5bb` as the shared accent for coordinated light and dark themes.
- Treat Liquid Glass effects as progressive enhancement: use translucent gradients and backdrop blur for the Results dock and actionable pills when supported, while preserving readable opaque fallbacks when unsupported, reduced transparency is requested, or forced colors are active.
- The service worker caches same-origin static assets only and implements no transformation endpoint.
- Use semantic navigation, headings, lists, fieldsets, textarea, buttons, dialogs, and live status regions.
- Maintain visible focus indicators and at least 44×44 CSS-pixel utility targets.
- Support browser zoom, large text, reduced motion, reduced transparency, and forced colors without hiding Results or actions.
- Explicitly label invisible/control catalog values and combining marks.

## Explicit limitations and exclusions

- The web app cannot register as an iOS keyboard, inspect text in other apps, expose a Globe key, or share App Group settings.
- Users transfer text to other apps through explicit copy/paste.
- No translation, language-variant conversion, CJK composition engine, Unicode Grep, Show Character, user accounts, network sync, server processing, or collaboration is included.
- Rendering differences caused by platform fonts are not conversion failures; textual labels and copy must remain available.

## Acceptance criteria

- A production static build can be deployed directly to Cloudflare Pages.
- Production code contains no transformation-related `fetch`, XHR, WebSocket, Worker API, or third-party endpoint.
- Representative parity tests cover every transformation family and all 35 style tables.
- Type checking and tests pass.
- The production app works at phone and desktop widths and retains one draft/history across sections.
- Browser storage contains preferences only.
- The interface is complete in English, Japanese, and Simplified Chinese; explicit web language selection persists locally.
- Current Safari, Chromium-based browsers, and Firefox support the bottom Results dock; Firefox 153 completed the recorded real-browser and offline-service-worker smoke check.
- The native Xcode project continues to build independently of the web target.
