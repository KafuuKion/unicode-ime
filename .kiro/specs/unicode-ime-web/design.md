# Unicode IME Web Design

## Overview

The web version is a static TypeScript progressive web application in `Web/`. Cloudflare Pages serves the production `Web/dist/` output. All Unicode processing is compiled into browser JavaScript and executes synchronously on the client.

The native application remains the behavioral reference. The browser port excludes keyboard-only `MacOptionKeyMap` and `ReplacementTargetPlanner` behavior because a webpage owns its editor selection directly and cannot become a system keyboard.

## Technology

- TypeScript with strict checking
- Native DOM APIs and ES modules
- No runtime framework and no runtime package dependency
- One exact, pinned TypeScript development dependency
- Node's built-in test runner
- A small Node build script that copies static assets after TypeScript compilation
- CSS custom properties and media queries for responsive/adaptive presentation

This avoids a client runtime dependency while keeping the conversion core typed and independently testable.

## Repository layout

```text
Web/
├── package.json
├── package-lock.json
├── tsconfig.json
├── tsconfig.test.json
├── index.html
├── scripts/build.mjs
├── public/
│   ├── manifest.webmanifest
│   ├── service-worker.js
│   └── icon.svg
├── src/
│   ├── main.ts
│   ├── localization.ts
│   ├── styles.css
│   ├── core/
│   │   ├── unicode.ts
│   │   ├── textStyles.ts
│   │   ├── braille.ts
│   │   ├── fractions.ts
│   │   ├── interleave.ts
│   │   ├── combining.ts
│   │   ├── percent.ts
│   │   ├── escapes.ts
│   │   ├── punycode.ts
│   │   ├── idn.ts
│   │   ├── dakuten.ts
│   │   ├── katakana.ts
│   │   └── operations.ts
│   ├── state/
│   │   ├── model.ts
│   │   └── preferences.ts
│   └── ui/
│       ├── app.ts
│       ├── catalog.ts
│       ├── result.ts
│       ├── results.ts
│       ├── settings.ts
│       ├── notices.ts
│       ├── layout.ts
│       └── dom.ts
└── tests/
    └── *.test.ts
```

`dist/` and temporary test output are ignored.

## Unicode boundary

Different native operations use different text units:

- Code points: style mapping, escapes, Punycode
- UTF-8 bytes: percent conversion and DNS byte limits
- Extended graphemes: backward styles, interleave, combining effects, dakuten, Katakana
- UTF-16 offsets: textarea selection and JavaScript slicing

`core/unicode.ts` centralizes these boundaries. `Intl.Segmenter` supplies grapheme segmentation. Code-point iteration uses `for...of`/`Array.from`; it must not use UTF-16 indexing for transformation internals.

## Transformation core

Each transformation module is pure: input plus options produces output or a typed error/result. No core module imports DOM, storage, clipboard, files, service workers, or network APIs.

`core/operations.ts` defines a discriminated operation descriptor and one dispatcher. UI previews, result dialogs, Copy, and Replace all derive from the same operation result so they cannot diverge.

Text style tables are literal ports of the Swift scalar tables. Unsupported text is preserved. Punycode and DNS validation are explicit TypeScript ports; browser `URL.hostname` is used only for the browser's UTS #46 ToASCII step, followed by the same canonical and length validation used by the native core.

## State model

The app owns one mutable state object:

```ts
type AppState = {
  draft: string;
  revision: number;
  selection: { start: number; end: number; revision: number } | null;
  activeSection: 'styles' | 'transformations' | 'escapes';
  history: { past: Snapshot[]; future: Snapshot[] };
  preferences: Preferences;
  selectedTransformation: TransformationId;
  escapeOperation: 'encode' | 'decode';
  zalgoSeed: bigint;
  message: UiMessage | null;
};
```

Output remains derived data rather than mutable state. Zalgo seed changes only through Regenerate. Draft, history, selection, and seed remain in memory. Preferences, including an explicit display-language choice, are stored in `localStorage`.

## Localization

`localization.ts` owns the English, Japanese, and Simplified Chinese interface catalogs. With no saved choice, startup resolves the browser's preferred language; an explicit user choice is written through the existing preferences store. Rendering, status messages, dialogs, and accessibility labels use the active catalog. Core operation descriptors and transformed output remain locale-independent.

## History

Every committed text change records the previous complete draft and action name. Undo moves the current draft to `future`; redo reverses that move. New edits clear `future`. Consecutive plain typing input may be coalesced; transformation, paste, import, Clear, and Replace are always distinct history entries.

The app intercepts keyboard history commands and `beforeinput` history events. It does not assume script-driven edits join browser-native textarea history consistently.

## UI rendering

The app uses small render functions and event delegation rather than a virtual-DOM runtime. Main render boundaries are navigation, editor/actions, active panel, the fixed bottom Results dock, the page-top history/navigation toolbar, the shell Settings panel, dialogs/notices, and the status region.

The active section publishes one derived operation result to both the Results dock and full-result dialogs. The dock keeps Copy, Replace Input, Clear, and Show Full Result in one compact icon row, including at phone width. Copy and Replace share the same empty-result/hard-error disabled state in both surfaces, while Clear follows whether the draft is empty. Undo, Redo, and Scroll to Bottom are icon controls in normal page-header flow rather than part of the dock. All icon-only controls use localized labels for both their accessible names and tooltips, while decorative SVGs remain hidden from assistive technology. CSS reserves bottom content space equal to the dock footprint so the final section controls remain reachable. Scroll to Bottom targets the active panel's final content, not an inline Result element.

The textarea is not recreated while typing. Render functions update controls and panels around the stable editor element. Selection events update retained UTF-16 offsets. A stale revision converts the target back to Entire Input rather than applying an old range.

At compact width, the bottom shelf contains a grouped Styles/Transformations/Escapes selector and a separate Settings action as four equal grid items. At wide width, the shelf is hidden and the persistent sidebar provides the same section state and Settings entry. Settings controls theme, language, automatic/manual PWA update checks, and the import limit without owning draft state.

## Visual presentation

System, Light, and Dark palettes share the `#35c7c3` accent; Light derives darker tint and prominent-fill shades from it so accent text and white-on-accent labels keep readable contrast. Clear uses the Hatsune Miku magenta accent while error text retains danger red. Liquid Glass applies to the whole app as two material layers. Floating surfaces get backdrop-filtered glass when the browser supports it: the sidebar or compact shelf and page toolbar, the Results dock, Full Result, Settings, and notices. In-flow cards, the editor, lists, and controls use translucent fills without their own blur, so glass never stacks on glass and stays reserved for content-overlaying surfaces. Glass elements never sit under an ancestor with opacity, filter, mask, or clip-path, which would flatten their backdrop. Every material is lit from one top-left source. Glass surfaces, cards, and raised controls carry a one-pixel specular rim, drawn as a masked gradient ring on a pseudo-element, so the rim follows any radius and never touches an ancestor of a blurred surface. Depth comes from a fixed shadow ladder: nested cards, in-flow cards, raised beads, floating chrome, and finally the Results dock with the Full Result and Settings sheets that rise over it. That top tier also uses a denser tint, so it reads as the frontmost layer above scrolling content. Buttons, selection indicators, select menus, and checked checkboxes are glossy convex beads, while text fields, switch and slider tracks, and the Transformation Options tray are recessed wells. The editor input is monospaced; previews and results keep the proportional system font so transformed glyphs read naturally. Unsupported browsers and reduced-transparency or forced-colors preferences receive readable opaque fallbacks. Transformation Options fieldsets remain visibly separate from selected transformation rows. Reduced-motion preferences suppress nonessential panel, dock, theme, and navigation motion without changing state transitions.

## Clipboard and import services

Clipboard and files are the only content-bearing browser side effects:

- `navigator.clipboard.readText()` and `.writeText()` run only from user actions.
- Paste events replace the complete draft.
- Focused-editor copy remains native; unfocused copy supplies the active result.
- The shipped UI intentionally has no formal file-picker control; file import is reached by drag/drop.
- Dropped-file metadata is checked before `arrayBuffer()` and a confirmation dialog precedes decoding.
- Decode supports UTF-8 and BOM-directed UTF-16LE/BE.

No content leaves the browser.

## PWA and static deployment

The manifest defines standalone display, the `#35c7c3` theme color, and the SVG icon. The service worker caches same-origin static assets only and supports offline app-shell reload after a successful online load; it does not intercept or create transformation APIs.

The build writes `dist/service-worker.js` from the tracked template and injects a deployment version into both the script bytes and cache namespace. Cloudflare Pages uses `CF_PAGES_COMMIT_SHA`; other build environments use `GITHUB_SHA` when available and a unique build identifier otherwise. This ensures a deployment that changes only HTML, CSS, or application modules still installs a new waiting worker. Registration uses `updateViaCache: 'none'` so an explicit check reaches the deployed worker script rather than a cached HTTP response.

Automatic checks are enabled by default and run after registration and when the app returns online or visible. Settings also offers a manual check. An installed replacement remains the waiting worker until the app presents Update Now/Later; only Update Now posts `SKIP_WAITING`, and `controllerchange` performs the reload. Therefore discovery/download never replaces an in-memory draft without the user's explicit update action.

The build output contains only static files. Cloudflare Pages configuration:

- Root directory: `Web`
- Build command: `npm run build`
- Output directory: `dist`
- Node version: current Node 24 LTS

The production Pages site is intentionally public. The repository and static app contain no login, identity allowlist, password, token, or other application access control.

## Errors

- Percent and IDN failures preserve source output, show a concise error, and disable Copy/Replace.
- Escape decoding preserves invalid fragments, lists issues, and allows Copy/Replace.
- Clipboard permission failures and unsupported file encodings leave the draft unchanged.
- Unsupported `Intl.Segmenter` prevents startup and displays a compatibility message.

## Compact mobile fixed layers and overlays

The compact shelf has a fixed 72-pixel outer height. Its grouped section control uses six-pixel internal insets, and the selected bubble is measured from the selected button's current bounding rectangle rather than stale offset coordinates. The Results dock computes its bottom inset from the observed shelf height, the safe-area inset, and the visual viewport's bottom occlusion.

`pageshow`, foreground visibility, window resize, visual-viewport resize/scroll, and shelf resize all schedule one animation-frame layout synchronization. The pass refreshes the visible viewport height and bottom occlusion, forces fixed-layer layout, and repositions navigation/theme bubbles without animation. The top Undo/Redo/Scroll toolbar remains anchored to a constant screen inset so stale visual-viewport top offsets cannot move it down the page.

Full Result uses a non-modal semantic `dialog` plus an application-owned scrim. This keeps the navigation layer above and interactive instead of placing the dialog in the browser top layer. Layer order is Results, Full Result scrim/dialog, Settings scrim/panel, then navigation and the mobile page toolbar. Opening Settings makes content and the underlying result surface inert but leaves navigation interactive; it does not close Full Result.

Derived result rendering separates content updates from presentation state. The dock receives one initial entrance class and later rerenders do not restart it. Settings forces one layout frame between removing `hidden` and adding its visible class so its transition always runs. Full Result uses a 360 ms entrance and 260 ms exit unless reduced motion is requested.

Transformation controls keep the semantic `fieldset`/`legend`, but the legend and a dedicated controls body are both inside the same panel. Theme-specific selection-mark variables provide dark-on-light and bright-on-dark checkbox ticks. The compact viewport metadata and `touch-action` disable touch gesture zoom without affecting desktop keyboard zoom.

## Validation

- TypeScript strict type check
- Node unit tests for all transformation families and 35 style table cardinality/fixtures
- Production static build
- Inspection that `dist/` contains no server code and source has no transformation network calls
- Browser smoke checks at phone and desktop widths, with a recorded Firefox 153 real-browser check covering the fixed Results dock, three localized interfaces, 200% text, service-worker registration, and offline reload
- Native `UnicodeCore` tests remain the reference suite; the web tests carry representative golden vectors from each Swift suite

### Compact navigation follow-up

The visual-viewport bottom-occlusion calculation clamps negative `offsetTop` values to zero, preventing iOS rubber-band overscroll from lifting the shelf and Results together while retaining resize-based keyboard handling. Section navigation closes Settings before switching or repeat-scrolling; the Settings control itself toggles. Catalog headings omit count pills, the compact selection bubble receives a two-pixel optical upward adjustment, theme labels have an explicit foreground stacking level, and Options margins shift four pixels downward without changing total occupied height.

### Theme-correct startup frame

The blocking theme bootstrap remains ahead of all rendered content. A minimal inline style immediately after it paints `html` and `body` with the saved theme's canvas before the external stylesheet is available; its media-query fallback also covers a missing or blocked preference read. The manifest's single initial background uses `#141b1b`, matching the shipped dark canvas, so an iOS process relaunch does not expose the previous light fallback before document rendering begins.

### App-theme-aware status-bar seam

The document carries one mutable `theme-color` meta element rather than separate system-media entries. The blocking theme bootstrap resolves the saved System/Light/Dark preference and writes both `data-theme` and the matching canvas color (`#edf3f2` or `#141b1b`) before external CSS. The runtime theme path performs those same two writes together, including delayed palette swaps used by the theme transition and System-mode media changes.

The installed PWA retains the normal non-translucent iPhone status-bar mode so iOS can preserve readable icon contrast in both palettes. Because that region is iOS-owned and solid-colored, the page's upper ambient field begins at the identical canvas color and fades its first glow in below the viewport edge. This creates a continuous visual background without claiming that CSS is physically painted beneath the status bar.
