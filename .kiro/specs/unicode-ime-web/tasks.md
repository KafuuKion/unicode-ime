# Unicode IME Web Implementation Tasks

Status: Complete and validated

Each task must leave the static app in a buildable state. All text processing remains client-side.

- [x] **1. Static TypeScript foundation** — Add the `Web/` project, strict compiler configuration, pinned TypeScript development dependency, static build script, base semantic HTML, adaptive CSS, and repository ignore rules for web build/test output.
- [x] **2. Unicode primitives and 35 Text Styles** — Add code-point/grapheme/UTF-8 helpers, exact reviewed style tables, host display order, backward grapheme handling, Tag labeling, and style parity tests.
- [x] **3. Core transformations** — Port Braille, fractions, interleave catalog/positions, fixed overlays, stable seeded Zalgo, percent encoding/decoding, dakuten categories, and idempotent half-width Katakana with representative native vectors.
- [x] **4. Escapes and modern IDN** — Port common/broad Unicode escape scanning, RFC 3492 Punycode, UTS #46 browser ToASCII integration, explicit canonical DNS validation, and malformed-input tests.
- [x] **5. Shared editor and history** — Implement one draft, validated selection targeting, one undo/redo history, Replace/Clear, Scroll to Bottom, keyboard shortcuts, and one derived result shared by the fixed bottom Results dock and dialogs.
- [x] **6. Responsive Text Styles UI** — Implement compact tabs/wide sidebar, exact style order, independent persistent Favorites, selected-row repeat dialog, visible Copy/Replace actions, invisible Tag descriptions, and coordinated `#39c5bb` light/dark styling.
- [x] **7. Transformations and Escapes UI** — Implement exact transformation group order, conditional controls/defaults, stable Zalgo regeneration, errors/issues, full result dialogs, and persisted browser-local options.
- [x] **8. Clipboard and file import** — Add explicit clipboard read/write, focused-source copy routing, whole-input paste, drag/drop plus mobile picker, size confirmation, UTF-8/BOM UTF-16 decoding, and history integration.
- [x] **9. PWA and Cloudflare Pages output** — Add manifest, icon, service worker, install metadata, static `dist/` build, and deployment notes encoded in the persistent design without adding a backend.
- [x] **10. Accessibility and responsive validation** — Verified semantic headings/navigation/lists, labeled editor and modal, focus transfer, live status region, 44-point controls, 200% root text without horizontal overflow or Results/tab overlap, unobscured final content above the Results dock, reduced-motion/reduced-transparency fallbacks, forced-colors rules, and 1440×900 plus 390×844 layouts.
- [x] **11. Final automated validation** — Strict type checking passed; all 12 web tests passed; the production build completed; the static artifact, persistence boundary, and network boundary were inspected; browser desktop/mobile/offline smoke checks passed with no console errors; and all 78 native UnicodeCore tests in 13 suites passed.
- [x] **12. Localized bottom Results and Firefox smoke** — Move every active result into a fixed bottom dock with reserved content space, rename navigation to Scroll to Bottom, add English/Japanese/Simplified Chinese UI with browser-default and explicitly persisted language selection, apply the `#39c5bb` light/dark theme with progressive Liquid Glass and reduced-motion/transparency fallbacks, and complete Firefox 153 real-browser plus offline-service-worker smoke checks. Transformation output is unchanged; no runtime dependency or test suite was added.
- [x] **13. Compact Glass Results controls** — Keep Undo, Redo, and Scroll to Bottom in a page-top icon toolbar; replace their labels and the four Results action labels with localized accessible SVG controls; keep all Results actions on one compact phone-width row; strengthen supported Liquid Glass gradients and backdrop blur while retaining opaque accessibility fallbacks; separate Transformation Options from selected rows; and style Clear with the Miku magenta accent while preserving red for errors. Conversion behavior, keyboard history, runtime dependencies, and tests are unchanged.

## Acceptance checklist

- [x] All 35 style mappings are present and unsupported text is preserved.
- [x] Every native host transformation family has a local browser implementation.
- [x] Selection targets only one current textarea range; otherwise the entire draft is used.
- [x] Favorites, conversion preferences, and an explicit display-language choice persist, while draft/history/content do not.
- [x] The bottom Results dock remains visible without obscuring final section content, and Scroll to Bottom reaches that content.
- [x] English, Japanese, and Simplified Chinese interfaces are complete.
- [x] Clipboard and files require explicit user actions.
- [x] The PWA makes no transformation-related network request.
- [x] `dist/` is directly deployable to Cloudflare Pages.
- [x] The Cloudflare Pages deployment is intentionally public, and the application contains no login or identity allowlist.
- [x] Type checking, tests, and production build pass.
- [x] The native project and package continue to pass their existing validation.

## Final validation record

- Web: TypeScript 5.7.3 strict type check passed; 12 Node tests passed with zero failures; static production build completed.
- Artifact: `dist/` contains the HTML, stylesheet, manifest, icon, service worker, and all compiled core/state/UI modules. Generated `dist/`, `.test-dist/`, and `node_modules/` remain ignored.
- Privacy: application code makes no network request; the service worker fetches only same-origin static assets. The only browser storage key is `unicode-ime.preferences.v1`, containing preferences, favorites, and an explicit display-language choice rather than draft text or history.
- Browser: Firefox 153 real-browser smoke covered the fixed Results dock, reserved bottom space, Scroll to Bottom, all three localized interfaces, 390×844 layout, 200% text, localStorage-write denial, service-worker registration, and offline reload. It reported zero console or page errors.
- Accessibility media: at 200% root text the 390-pixel layout had no horizontal overflow or Results/tab overlap; reduced motion, reduced transparency, and forced-colors fallbacks remain defined.
- Compact Results refinement: a focused Firefox 153 rerun verified that Undo, Redo, and Scroll to Bottom remain in the page header; all seven icon-only controls expose localized accessible names and matching tooltips while hiding decorative SVGs; the four Results actions share one row with 80×44 CSS-pixel targets at 390×844; the row, horizontal bounds, and dock/tab separation remain intact at 200% root text; computed styles include the Results gradient with `saturate(1.5) blur(28px)` and button gradients/blur; Transformation Options has a 14px top margin; Clear uses a distinct magenta color rather than error red; and no console or page errors were reported. The dock entrance is opacity-only so its animation does not temporarily shrink targets or cross the tab boundary.
- Native baseline: the earlier UnicodeCore run passed 78 tests in 13 suites. This presentation/localization milestone does not change transformation output or keyboard behavior and adds no runtime dependency or test suite.
