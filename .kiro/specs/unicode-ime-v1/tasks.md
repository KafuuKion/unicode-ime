# Unicode IME v1 Implementation Tasks

Status: Implementation complete through Task 19; the existing automated-validation baseline and provisioning/device-only runtime checks remain as recorded below.

Each task leaves a working, demoable increment. Targeted tests and builds are recorded below, followed by the exact device checks that cannot be completed in the repository environment.

- [x] **1. Shared module and host shells** — Create `UnicodeCore` with an identity transformation and multilingual preservation test. Replace the template UI with adaptive Text Styles, Transformations, and Unicode Escapes navigation and an editor shell. Build iPhone, iPad, and macOS.
- [x] **2. First style slice** — Implement Fullwidth, Circled, and Math Bold; add selection-aware conversion, preview, Copy, Replace Input, and Clear.
- [x] **3. Complete 35 styles** — Add all remaining Unicode Toys mappings, invisible Tag labeling, and backward grapheme reordering.
- [x] **4. Adaptive host and preferences** — Finish host navigation/editor behavior; persist the active host style; apply the approved preview priority order; add repeat-tap result popovers, directional swipe actions, adaptive light/dark presentation, prominent result actions, and reachable navigation-toolbar Undo/Redo controls.
- [x] **5. Braille and fractions** — Add explicit Braille encode/decode and all documented fraction outputs.
- [x] **6. Interleave and combining effects** — Add the complete interleave catalog, configurable Zalgo, and fixed overlays.
- [x] **7. Percent encoding and escapes** — Add UTF-8 percent conversion and common/broad Unicode escape modes.
- [x] **8. Modern IDN/Punycode** — Add RFC 3492 with nontransitional UTS #46 processing and validation.
- [x] **9. Dakuten/handakuten** — Add grapheme-aware U+3099/U+309A insertion and category settings.
- [x] **10. Half-width Katakana** — Add idempotent narrow conversion with combining U+3099/U+309A output.
- [x] **10a. Host clipboard and direct import** — Add separate default-on process-once launch and later-activation clipboard reads, one-click and `⌘V` whole-input replacement, native source `⌘C` while the editor is focused and selection-scoped-or-whole active-result `⌘C` when unfocused, global-coordinate outside-tap focus dismissal that preserves editor double-tap selection and retained nonempty ranges, and confirmed size-limited text-file drops with automatic Foundation encoding detection and shared Undo/Redo.
- [x] **10b. Shared catalog priorities** — Add persistent, independently toggled host Text Style favorites in a nonduplicated leading section; reorder host Transformation groups to Dakuten/handakuten, Half-width Katakana, Interleave, Zalgo/fixed overlays, percent encoding, Fractions, IDN/Punycode, Braille; and use the same shared order/favorites in the keyboard.
- [x] **11. Keyboard extension shell** — Apply the approved target, App Group, Full Access, and iOS/iPadOS-only configuration; add Apple-like US QWERTY and Globe; explain that Full Access is used only for shared settings and explicit clipboard actions.
- [x] **12. Styled typing and layouts** — Add Shift, Caps Lock, Delete repeat, numeric/symbol layouts, device geometries, shared style/favorite synchronization, the exact scrollable Cut/Copy/Paste–Apply/Current Tool/Target/Favorites/Repeat toolbar, and hold-Space horizontal cursor mode.
- [x] **13. Contextual Return and options** — Add return-type labels, Send long-press U+2028, contextual capitalization, and optional double-space period.
- [x] **14. Complete utility panel** — Add downward style-strip expansion into a nonwrapping Text Styles/Transformations/Unicode Escapes pager, vertical catalogs with shared Favorites first, the approved Transformation group order, collapse controls, and complete selected-text utility actions.
- [x] **15. Sentence and field targeting** — Add multilingual sentence planning and confirmed available-field fallback.
- [x] **16. Mobile macOS Option layers** — Add Option/Option-Shift mappings and dead-key composition. Baseline tables and pure tests are complete; exhaustive comparison with macOS Keyboard Viewer remains a manual release check.
- [x] **17. Setup, accessibility, and final validation** — Add installation/limitation guidance, Dynamic Type, VoiceOver actions, pure integration logic tests, end-to-end build validation, prominent result actions, and reachable navigation-toolbar Undo/Redo controls. Device interaction checks remain listed below rather than being claimed as automated.
- [x] **18. Localized floating Results host presentation** — Move active host results and actions into a bottom `safeAreaInset` surface with reserved content space, replace Scroll to Result with Scroll to Bottom, add English/Japanese/Simplified Chinese system-language localization, and make scrolling honor Reduce Motion. Transformation output and keyboard behavior are unchanged; no dependency or test suite was added.
- [x] **19. Native Liquid Glass host experience** — Add the ambient native Glass shell, Glass cards and actions with Reduce Transparency fallbacks, one shell-level Settings sheet, explicit `.fileImporter` routed through the existing drop/import pipeline, and one fixed four-icon Results row with explicit full-result presentation in every section. Expanded results retain only Copy/Replace/Clear, Clear remains pink rather than destructive red, and `UnicodeCore`, keyboard behavior, selection, clipboard, App Group, signing, and identifiers remain unchanged. No dependency or test suite was added.

## Tasks 11–17 validation evidence

- `UnicodeCore`: 78 tests in 13 suites passed, including multilingual replacement targeting and Option/dead-key tables.
- Generic iOS Simulator host build succeeded and embedded the compiled `Unicode IME Keyboard.appex`.
- Phone-family and iPad-family builds each produced a host app containing the compiled keyboard executable.
- macOS host build succeeded and did not embed the iOS keyboard extension.
- Host and extension identifiers, shared App Group entitlement, Full Access declaration, iOS-only embedding, and removal of visionOS/device-family 7 were verified in project configuration.
- Extension `Info.plist` and both entitlement plists pass `plutil -lint`.

## Task 18 implementation record

- Generic iOS Simulator and macOS Debug host builds succeeded after the Results/localization changes; the iOS build embedded the keyboard extension.
- Both products contain `ja.lproj` and `zh-Hans.lproj` resources. Each localization has the same 322 unique keys and matching format placeholders.
- Swift diagnostics and `.strings` plist validation passed. No transformation output, keyboard behavior, runtime dependency, or test suite changed.
- Existing provisioning and physical-device checks remain manual as listed below.

## Task 19 implementation record

- Native host source uses SwiftUI 26 `.glassEffect()` and `.buttonStyle(.glass)` with semantic opaque Reduce Transparency fallbacks; the system remains responsible for light/dark appearance.
- The shell owns Settings and file-import presentation. File selection and file drop share existing metadata, confirmation, security-scope, size-limit, automatic-decoding, replacement-history, and error behavior.
- Bottom Results surfaces keep four icon actions. Full-result sheets and row popovers show only Copy, Replace Input, and pink Clear; hard transformation errors disable Copy/Replace without changing the red error presentation.
- Swift frontend parsing, both localization plist checks, generic no-sign iOS Simulator and macOS Debug builds, existing `UnicodeCore` tests, whitespace validation, and the staged repository privacy check all passed for this milestone.
- Existing provisioning and physical-device checks remain manual as listed below.

## Manual deployment and runtime checks

These environment-dependent checks remain explicit and are not claimed complete:

1. Register `group.com.kafuukion.Unicode-IME` for both app identifiers in the Apple Developer portal if it is not already registered, then install a signed build.
2. In Settings → General → Keyboard → Keyboards, add Unicode IME Keyboard and enable Full Access.
3. Exercise normal, URL, email, secure, phone, and app-restricted fields; rotate on iPhone and iPad; verify geometry and Globe behavior.
4. Verify the exact toolbar, selection Cut/Copy, explicit Paste, hold-Space cursor movement, field confirmation, utility pager, favorites, and shared-setting refresh in host apps.
5. Verify host Liquid Glass readability with system light/dark appearance, Reduce Transparency, Dynamic Type, VoiceOver, the shell Settings sheet, picker/drop import, four-action Results docks, and three-action expanded results on iPhone, iPad, and macOS.
6. Verify contextual Return labels, Send hold for U+2028, and VoiceOver actions for Delete, Space, and Return.
7. Compare every Option and Option-Shift key, including dead-key composition and fallback, with macOS Keyboard Viewer.

## Task 1 acceptance criteria

- [x] Approved requirements, design, decisions, and tasks are stored under `.kiro/specs/unicode-ime-v1/`.
- [x] `Packages/UnicodeCore` is a valid local Swift package with no dependencies.
- [x] Its public identity API returns multilingual Unicode text byte-for-byte unchanged.
- [x] Swift Testing covers Latin, Han, Japanese, Korean, combining marks, emoji, and U+2028.
- [x] The host imports and uses `UnicodeCore`.
- [x] iPhone uses tab-based navigation.
- [x] iPad and macOS use sidebar navigation.
- [x] All three sections are reachable and a multiline multilingual editor is usable.
- [x] Package tests pass.
- [x] Host builds for an iPhone simulator, an iPad simulator, and macOS.
- [x] No signing, identifier, capability, deployment, or supported-platform setting changes occur in Task 1.
