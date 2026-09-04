# Unicode IME Web Implementation Tasks

Status: Task 19 implemented; target-iPhone status-bar acceptance pending

## Current work focus

As of 2026-09-04, ongoing project work is centered on the Web/PWA. Task 19 makes the iPhone status-bar background follow the resolved App theme rather than only the device theme, and blends the page's upper ambient field in from the same canvas color to remove the visible boundary. Startup/runtime contract checks, strict type checking, all 12 Web tests, the production build, and patch validation pass. This machine has no configured browser-capture backend; final status-bar and seam acceptance remains on the target iPhone.

Each task must leave the static app in a buildable state. All text processing remains client-side.

- [x] **1. Static TypeScript foundation** — Add the `Web/` project, strict compiler configuration, pinned TypeScript development dependency, static build script, base semantic HTML, adaptive CSS, and repository ignore rules for web build/test output.
- [x] **2. Unicode primitives and 35 Text Styles** — Add code-point/grapheme/UTF-8 helpers, exact reviewed style tables, host display order, backward grapheme handling, Tag labeling, and style parity tests.
- [x] **3. Core transformations** — Port Braille, fractions, interleave catalog/positions, fixed overlays, stable seeded Zalgo, percent encoding/decoding, dakuten categories, and idempotent half-width Katakana with representative native vectors.
- [x] **4. Escapes and modern IDN** — Port common/broad Unicode escape scanning, RFC 3492 Punycode, UTS #46 browser ToASCII integration, explicit canonical DNS validation, and malformed-input tests.
- [x] **5. Shared editor and history** — Implement one draft, validated selection targeting, one undo/redo history, Replace/Clear, Scroll to Bottom, keyboard shortcuts, and one derived result shared by the fixed bottom Results dock and dialogs.
- [x] **6. Responsive Text Styles UI** — Implement compact tabs/wide sidebar, exact style order, independent persistent Favorites, selected-row repeat dialog, visible Copy/Replace actions, invisible Tag descriptions, and coordinated `#35c7c3` light/dark styling.
- [x] **7. Transformations and Escapes UI** — Implement exact transformation group order, conditional controls/defaults, stable Zalgo regeneration, errors/issues, full result dialogs, and persisted browser-local options.
- [x] **8. Clipboard and file import** — Add explicit clipboard read/write, focused-source copy routing, whole-input paste, drag/drop file import without a formal picker, size confirmation, UTF-8/BOM UTF-16 decoding, and history integration.
- [x] **9. PWA and Cloudflare Pages output** — Add manifest, icon, service worker, install metadata, static `dist/` build, and deployment notes encoded in the persistent design without adding a backend.
- [x] **10. Accessibility and responsive validation** — Verified semantic headings/navigation/lists, labeled editor and modal, focus transfer, live status region, 44-point controls, 200% root text without horizontal overflow or Results/tab overlap, unobscured final content above the Results dock, reduced-motion/reduced-transparency fallbacks, forced-colors rules, and 1440×900 plus 390×844 layouts.
- [x] **11. Final automated validation** — Strict type checking passed; all 12 web tests passed; the production build completed; the static artifact, persistence boundary, and network boundary were inspected; browser desktop/mobile/offline smoke checks passed with no console errors; and all 78 native UnicodeCore tests in 13 suites passed.
- [x] **12. Localized bottom Results and Firefox smoke** — Move every active result into a fixed bottom dock with reserved content space, rename navigation to Scroll to Bottom, add English/Japanese/Simplified Chinese UI with browser-default and explicitly persisted language selection, apply the `#35c7c3` coordinated theme with progressive Liquid Glass and reduced-motion/transparency fallbacks, and complete Firefox 153 real-browser plus offline-service-worker smoke checks. Transformation output is unchanged; no runtime dependency or test suite was added.
- [x] **13. Compact Glass Results controls** — Keep Undo, Redo, and Scroll to Bottom in a page-top icon toolbar; replace their labels and the four Results action labels with localized accessible SVG controls; keep all Results actions on one compact phone-width row; separate Transformation Options from selected rows; and style Clear with the Miku magenta accent while preserving red for errors. This earlier Results-only visual milestone is superseded by Task 14's app-wide Glass shell; conversion behavior, keyboard history, runtime dependencies, and tests remain unchanged.
- [x] **14. App-wide Glass shell, Settings, and PWA updates** — Apply the current Liquid Glass treatment across shell panels, cards/editor controls, Results, Settings, dialogs/notices, and action buttons; persist System/Light/Dark theme and default-on automatic-update choices; expose manual checks and explicit waiting-worker Update Now/Later activation; replace compact navigation with the four-item sections-plus-Settings shelf; remove the formal file picker while retaining paste/drop import; use `#35c7c3` for CSS and manifest accent; and keep full-result Copy/Replace/Clear disabled states aligned with the Results dock.

- [x] **15. iPhone fixed layers and interaction refinement** — Keep Results above the measured shelf and safe area; normalize the compact Glass shelf and selection bubble; restore Settings and slightly lengthen Full Result motion; stop replaying Results motion on derived updates; place the Options label inside its control panel; use theme-contrast selection marks; refresh fixed layers after foreground/viewport changes; disable compact touch zoom; and keep navigation interactive above Full Result and Settings while Settings preserves and covers an open Full Result. Strict type checking, all 12 Web tests, the production build, and mobile interaction contract checks pass. An independent source review found and resolved two reachable overlay regressions: Settings no longer inerts the page-top toolbar, and the Full Result scrim remains hit-testable through its exit animation. Final visual and motion acceptance remains to be performed on the target iPhone because this machine has no configured browser-capture backend.

- [x] **16. Deployment-derived PWA update discovery** — Replace the fixed `unicode-ime-shell-v4` cache with a deployment-version placeholder, inject the Cloudflare commit SHA or a safe build fallback into the production worker, and register with `updateViaCache: 'none'`. This makes HTML/CSS/module-only deployments produce a byte-different waiting worker while preserving explicit Update Now activation.

- [x] **17. Compact iPhone follow-up alignment** — Clamp rubber-band viewport offsets so fixed bottom layers stay anchored; make Settings toggle and close through normal section navigation; keep theme labels above their bubble; optically raise the compact section bubble; remove catalog count badges; and lower Transformation Options by four pixels without changing its total footprint. Strict type checking, all 12 Web tests, the production build, targeted interaction-contract checks, and patch validation pass. Final visual acceptance remains on the target iPhone.

- [x] **18. Dark-mode resume startup frame** — Paint a saved-theme-aware critical `html`/`body` background before the external stylesheet and use `#141b1b` as the manifest process-relaunch fallback. Manifest parsing, the production build, generated-artifact ordering/content checks, and patch validation pass. Final long-suspension resume acceptance remains on the target iPhone.

- [x] **19. App-theme-aware iPhone status bar** — Replace system-only theme-color media entries with one startup- and runtime-synchronized status-bar color based on the resolved App theme, and fade the upper ambient background in from the same Light/Dark canvas color so the iOS-owned status-bar region meets the page without a visible seam. Preserve normal adaptive status-bar icon contrast rather than enabling translucent full-screen drawing. Startup/runtime contract checks, strict type checking, all 12 Web tests, the production build, and patch validation pass. Target-iPhone visual acceptance remains pending.

## Acceptance checklist

- [x] All 35 style mappings are present and unsupported text is preserved.
- [x] Every native host transformation family has a local browser implementation.
- [x] Selection targets only one current textarea range; otherwise the entire draft is used.
- [x] Favorites, conversion preferences, explicit language, theme, and automatic-update choices persist, while draft/history/content do not.
- [x] The bottom Results dock remains visible without obscuring final section content, and Scroll to Bottom reaches that content.
- [x] Compact layout exposes the three sections and Settings in one four-item shelf.
- [x] English, Japanese, and Simplified Chinese interfaces are complete.
- [x] Clipboard and files require explicit user actions; files are imported by drop rather than a formal picker.
- [x] PWA updates remain waiting until explicit Update Now activation.
- [x] The PWA makes no transformation-related network request.
- [x] `dist/` is directly deployable to Cloudflare Pages.
- [x] The Cloudflare Pages deployment is intentionally public, and the application contains no login or identity allowlist.
- [x] Type checking, tests, and production build pass.
- [x] The native project and package continue to pass their existing validation.

## Final validation record

- Web baseline: TypeScript 5.7.3 strict type check passed; 12 Node tests passed with zero failures; static production build completed.
- Artifact: `dist/` contains the HTML, stylesheet, manifest, icon, service worker, and all compiled core/state/UI modules. Generated `dist/`, `.test-dist/`, and `node_modules/` remain ignored.
- Privacy: application code makes no network request; the service worker fetches only same-origin static assets. The only browser storage key is `unicode-ime.preferences.v1`, containing preferences rather than draft text or history.
- Browser baseline: Firefox 153 real-browser smoke covered the fixed Results dock, reserved bottom space, Scroll to Bottom, all three localized interfaces, 390×844 layout, 200% text, localStorage-write denial, service-worker registration, and offline reload. It reported zero console or page errors.
- Accessibility media: at 200% root text the 390-pixel layout had no horizontal overflow or Results/tab overlap; reduced motion, reduced transparency, and forced-colors fallbacks remain defined.
- Current Glass refinement: the strict TypeScript type check, existing Node tests, and static production build passed. The rebuilt manifest contains the `#35c7c3` theme color; source and semantic inspection confirm app-wide Glass classes, the compact four-item shelf, shell Settings, persisted theme/automatic-update controls, the waiting-worker Update Now/Later flow, no formal file input, and synchronized dock/dialog disabled states. The earlier Task 13 opacity-only and exact blur/margin statements are not retained because the current app-wide design supersedes those implementation values.
- Native baseline: the earlier UnicodeCore run passed 78 tests in 13 suites. Web presentation/preferences changes do not change transformation output or keyboard behavior and add no runtime dependency or test suite.
