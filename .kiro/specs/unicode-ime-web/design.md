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
├── scripts/
│   ├── build.mjs
│   ├── clean.mjs
│   └── prepare-local-art.mjs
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
│   │   ├── width.ts
│   │   ├── tag.ts
│   │   └── operations.ts
│   ├── state/
│   │   ├── model.ts
│   │   └── preferences.ts
│   ├── designs/
│   │   └── snowMiku/
│   │       ├── art.ts
│   │       ├── scenery.ts
│   │       └── scenery.css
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

`dist/` and temporary test output are ignored, as are the personal edition's `local-art/` and `dist-local/`.

## Unicode boundary

Different native operations use different text units:

- Code points: style mapping, escapes, Punycode, width and Kana conversion, tag characters
- UTF-8 bytes: percent conversion and DNS byte limits
- Extended graphemes: backward styles, interleave, combining effects, dakuten
- UTF-16 offsets: textarea selection and JavaScript slicing

`core/unicode.ts` centralizes these boundaries. `Intl.Segmenter` supplies grapheme segmentation. Code-point iteration uses `for...of`/`Array.from`; it must not use UTF-16 indexing for transformation internals.

## Transformation core

Each transformation module is pure: input plus options produces output or a typed error/result. No core module imports DOM, storage, clipboard, files, service workers, or network APIs.

`core/operations.ts` defines a discriminated operation descriptor and one dispatcher. UI previews, result dialogs, Copy, and Replace all derive from the same operation result so they cannot diverge.

Text style tables are literal ports of the Swift scalar tables. On the web, Fullwidth and Tag are Transformations rather than styles. `core/width.ts` derives full-width and half-width from the Unicode `<narrow>`/`<wide>` compatibility pairs. It also converts between Hiragana and Katakana. A voicing mark after a half-width Katakana letter is carried as combining U+3099/U+309A and composes where Unicode has a precomposed letter; a standalone mark trades ﾞﾟ and ゛゜ as an ordinary width pair. Half-width decides this from its own output, so it stays idempotent. `core/tag.ts` produces the invisible tag scalars. `STYLE_GROUPS` splits the 33 styles into five families, and `HOST_STYLE_ORDER` is their concatenation. Unsupported text is preserved. Punycode and DNS validation are explicit TypeScript ports; browser `URL.hostname` is used only for the browser's UTS #46 ToASCII step, followed by the same canonical and length validation used by the native core.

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

The textarea is not recreated while typing. Render functions update controls and panels around the stable editor element. Selection events update retained UTF-16 offsets. A stale revision converts the target back to Entire Input rather than applying an old range. While the editor has focus, `selectionchange` also resyncs the offsets, so a click or arrow key that collapses the selection returns the target to Entire Input. Focus leaving the editor keeps the last selection, so the result actions still apply to it.

Navigation uses the same two pieces at every width: a glass capsule holding the Styles/Transformations/Escapes sections, and a round Settings button. At compact width they form the bottom shelf; Settings keeps the trailing edge and the capsule stretches across the rest of the row, and each symbol keeps a short label. At wide width they stand upright in a 72-pixel rail along the leading edge: the brand mark at the top, the sections capsule below it, and Settings at the foot, where it opens the popover beside the rail. Navigation never sits on the trailing edge, because on a real device it reads as system UI there. The rail follows the input device. With a fine pointer, the sections and Settings rest as symbols only. While the pointer is over the rail column, or keyboard focus is inside it, each item's label track grows from `0fr` to `1fr` and the rail widens to the longest full name, floating over the page rather than reflowing it. It opens after 80 ms and closes after 160 ms, so crossing the rail does not flash it. It stays narrow while Settings is open, since the popover sits beside it. Each item's accessible name is its full name, so no tooltip is needed. Touch input, including wide tablets, keeps the short labels under the symbols. The page toolbar stays in the page header. The rail respects landscape safe-area insets, and the reading column, notices and Full Result are centred in the space to its right. Settings controls theme, language, automatic/manual PWA update checks, and the import limit without owning draft state.

## Visual presentation

System, Light, and Dark palettes share the accepted `#35c7c3` accent, with magenta for Clear and danger red for errors. The app uses translucent Liquid Glass across navigation, cards/editor, controls, Results, Settings, dialogs and notices. Cards, floating surfaces and controls keep the simplified layout while sharing directional edge reflections, soft inner highlights and a shadow hierarchy that places Results and sheets above the content. Floating surfaces use the saved backdrop-blur radius; cards use .8 of it and controls .6. Neutral and accent buttons use transparent gradients rather than solid fills. Segmented controls share the navigation's tinted glass bead and tinted selected label, but their track is a shallow well rather than raised glass, so segmented, switch and slider tracks all sit at one depth inside a Settings group. The slider fill and a switched-on track share one near-solid accent tint, so a control that is on reads as live and adjustable. The slider shows no fill at its minimum and fills the whole track at its maximum. Their knobs are white glass beads that blur the fill beneath them. Select values use the normal ink color rather than the accent. Result text sits in a recessed well inside the Results glass. List rows take their hover and press fill across the full card width; a style row lights as a whole, star included, and the star adds its own disc. Light theme uses dark ticks and text on pale tinted controls; Dark uses brighter marks. The page toolbar is glass on both desktop and compact layouts. Backgrounds remain fixed and low in saturation. Navigation/theme selection bubbles, sheets and transformation disclosure animations are preserved, while transient notices fade in place. The editor input remains monospaced; previews and results keep the proportional system font. Reduced-transparency and unsupported-filter modes use opaque materials throughout, forced colors disable blur, and reduced motion suppresses nonessential motion. Component requirements and original project-message evidence are recorded in `docs/visual-restoration-2026-10-23.md`.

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

The manifest defines standalone display, the SVG icon, and `#fff8f0` (Snow Miku's Light canvas) as both its theme and background colour. The service worker caches same-origin static assets only and supports offline app-shell reload after a successful online load; it does not intercept or create transformation APIs.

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

The compact shelf has a fixed 72-pixel outer height. Its section capsule uses six-pixel internal insets, and the selected bubble is placed by CSS from the selected index and section count, so it needs no measured coordinates and follows the capsule along either axis. The Results dock computes its bottom inset from the observed shelf height, the safe-area inset, and the visual viewport's bottom occlusion.

`pageshow`, foreground visibility, window resize, visual-viewport resize/scroll, and shelf resize all schedule one animation-frame layout synchronization. The pass refreshes the visible viewport height and bottom occlusion, forces fixed-layer layout, and repositions navigation/theme bubbles without animation. The top Undo/Redo/Scroll toolbar remains anchored to a constant screen inset so stale visual-viewport top offsets cannot move it down the page.

Full Result uses a non-modal semantic `dialog` plus an application-owned scrim. This keeps the navigation layer above and interactive instead of placing the dialog in the browser top layer. Layer order is Results, Full Result scrim/dialog, Settings scrim/panel, then navigation and the floating page toolbar. Opening Settings makes content and the underlying result surface inert but leaves navigation interactive; it does not close Full Result.

Derived result rendering separates content updates from presentation state. The dock receives one initial entrance class and later rerenders do not restart it. Settings forces one layout frame between removing `hidden` and adding its visible class so its transition always runs. The dock and Full Result share one grid layout, so Full Result opens as a 360 ms eased geometry morph, the same duration as the Settings popover, from the dock's rectangle to its centered resting rectangle and closes back onto the dock. Text and shadow stay painted throughout. A layout change mid-flight retargets the morph from its current rectangle, and reduced motion opens and closes without it.

Transformation controls keep the semantic `fieldset`/`legend`, but the legend and a dedicated controls body are both inside the same panel. Theme-specific selection-mark variables provide dark-on-light and bright-on-dark checkbox ticks. The compact viewport metadata and `touch-action` disable touch gesture zoom without affecting desktop keyboard zoom.

## Validation

- TypeScript strict type check
- Node unit tests for all transformation families and 33 style table cardinality/fixtures
- Production static build
- Inspection that `dist/` contains no server code and source has no transformation network calls
- Browser smoke checks at phone and desktop widths, with a recorded Firefox 153 real-browser check covering the fixed Results dock, three localized interfaces, 200% text, service-worker registration, and offline reload
- Native `UnicodeCore` tests remain the reference suite; the web tests carry representative golden vectors from each Swift suite

### Compact navigation follow-up

The visual-viewport bottom-occlusion calculation clamps negative `offsetTop` values to zero, preventing iOS rubber-band overscroll from lifting the shelf and Results together while retaining resize-based keyboard handling. Section navigation closes Settings before switching or repeat-scrolling; the Settings control itself toggles. Catalog headings omit count pills, the compact selection bubble receives a two-pixel optical upward adjustment, theme labels have an explicit foreground stacking level, and Options margins shift four pixels downward without changing total occupied height.

### Theme-correct startup frame

The blocking theme bootstrap remains ahead of all rendered content. A minimal inline style immediately after it paints `html` and `body` with the saved theme's canvas before the external stylesheet is available; its media-query fallback also covers a missing or blocked preference read. Its selectors sit in `:where()`, so once the stylesheet loads, the stylesheet's morphing canvas takes over. The manifest's single initial background, and its theme colour, use `#fff8f0`, the canvas of the default design in Light, so an installed launch with nothing saved shows one colour from the splash to the first frame. A launch restoring Dark or Liquid Glass can show that canvas briefly before document rendering begins, since the manifest cannot follow a saved preference.

### Live theme morph

Theme switches do not use the View Transition API, because its snapshot cross-fade shows unblurred stills of the glass for the length of the switch. One registered number, `--dark` (`@property`, `<number>`, inherited), carries the theme instead: 0 in Light, 1 in Dark. Every themed colour is written as `color-mix(in srgb, LIGHT, DARK var(--d))` with `--d` equal to `--dark` as a percentage. A length that differs between themes adds its dark delta times `--dark`, and a shadow layer that only one theme draws fades its alpha. Gradients name sRGB interpolation, so the rest states paint exactly as the previous separate palettes did. A switch made while the page is showing adds a transient `theme-morph` class that transitions `--dark` over 280 ms and is removed after 400 ms. The live page therefore re-renders every frame and every backdrop filter keeps blurring the real content. Startup, restores and reduced motion skip the class and switch instantly. The opaque fallbacks for reduced transparency and unsupported filters are mixed the same way.

### App-theme-aware status-bar seam

The document carries one mutable `theme-color` meta element rather than separate system-media entries. The blocking theme bootstrap resolves the saved System/Light/Dark preference and writes both `data-theme` and the matching canvas color (`#edf3f2` or `#141b1b`) before external CSS. The runtime theme path performs those same two writes together in one state change, for user switches and System-mode media changes alike; the palette then morphs over 280 ms while `color-scheme` and the status-bar color change at once.

The installed PWA retains the normal non-translucent iPhone status-bar mode so iOS can preserve readable icon contrast in both palettes. Because that region is iOS-owned and solid-colored, the page's upper ambient field begins at the identical canvas color and fades its first glow in below the viewport edge. This creates a continuous visual background without claiming that CSS is physically painted beneath the status bar.

### Snow Miku design

`data-appearance` on the root selects the design (`liquid-glass` or `snow-miku`), alongside `data-theme`. Snow Miku is the default: `DEFAULT_PREFERENCES.appearance` is `snowMiku`, and the startup script chooses Liquid Glass only when it is stored. The startup script restores both and paints the design's canvas; `paintStatusBar` keeps the status-bar colour on the pair for the current design and theme. Snow Miku overrides tokens only, each as a `color-mix` on `--d`, so the components and the live theme morph are shared. Because `:root[data-appearance="snow-miku"]` outranks `:root`, each opaque fallback block repeats its own Snow Miku values. Switching design is immediate; only the scenery fades, over 360 ms, since it sits outside every glass ancestry.

`app.ts` imports `designs/snowMiku/scenery.js` the first time the design is shown. `mountScenery` loads `scenery.css`, prepends one fixed, `aria-hidden` layer behind the shell, and returns `show`, `hide` and `decorate`. `decorate` ties one card balloon to the editor card (trailing corner) and to the Results dock (leading corner, clear of Expand). It also ties one to each list group, alternating corners down the page from a corner chosen at mount. It runs again when a section's view is first attached. Offline before the first fetch, the colours still apply and the next showing retries.

`art.ts` holds the artwork as data: the public balloon shapes, the wallpaper pieces and the scatter, all on the skin's 3840×2160 canvas. `--u` is one canvas unit at cover scale, and each band keeps the wallpaper's own anchoring (`xMinYMin` for the awning, `xMinYMax` for the bottom band) so its pattern stays in phase. Both run the full width. Unlike the wallpaper, the scenery keeps no gingham column at the leading edge and no wash at the right, and dotted paper fills everything between the bands.

The field covers the whole window, behind the page as much as beside it, between the awning and the bottom band. At mount, `scatter` lays out one field for the edition's `REGIONS` from `crypto.getRandomValues`. It runs shuffled rounds of every shape and tone until balloons cover `DENSITY.balloons` of the regions' area, then places one ornament per `DENSITY.ornamentArea` square units. Each sprite gets a few random spots and keeps the first whose whole frame lies inside one region and clears the sprites already kept by `GAP`. `fieldArt` draws the kept sprites into one SVG whose viewBox is the field's frame, anchored at the canvas's bottom-right corner (`inset: auto 0 0 auto`). Its size is the frame in `--su`, so field units are canvas units. There is no `ResizeObserver`: a resize only rescales the SVG, so no element changes and no sprite moves relative to the canvas. `--su` is the canvas at the window's height, `max(100lvh, 100vw * 2160 / 5240) / 2160` in the public edition, so a wider window uncovers more of the canvas's left. Past the regions' 21:9 the field covers the width instead. The division comes last because Firefox rounds a length as small as one unit to 1/60 of a pixel. Every scenery SVG is pinned with `inset: 0`, since Firefox placed one a few pixels below its expected static position. The public edition mounts the field and no stage.

The local edition mounts the stage, which shares the field's corner. Its `--su` is `min(100lvh, 100vw * 2160 / 1419) / 2160`. The character's opaque extent reaches 1,335 units from the canvas's right, so 1,419 leaves an equal 84-unit margin on each side. At any width that holds that, she keeps the window's height and is simply right-aligned. A narrower window shrinks the stage to its width, which uncovers the canvas above, and the local regions add a column reaching up there. Once her picture decodes, it is drawn to a 48-column canvas, and its alpha becomes an `Outline`. The field is then scattered clear of the arch's ornaments and the outline, inserted between the arch and the picture, and faded in. A picture that cannot be read is kept clear of whole. One that fails to decode is hidden, and the field then keeps clear of the ornaments only. Where the width makes her shrink, the arch and the picture fade by the same measure, `--fit`, the share of her full height the width leaves her: `min(1, tan(atan2(100vw * 2160 / 1419, 100lvh)))`. `tan(atan2())` turns the ratio of two lengths into a number. Her opacity runs linearly from 1 at `--fit` 1 to the compact fade (.4 Light, .32 Dark) at .7, a phone's portrait ratio, and stays there below it. No media query touches the stage, so her size and her fade change together, continuously, at every width. A browser without CSS trigonometry finds the declaration invalid at computed-value time and keeps her opaque.

The build lists every file under `assets/designs/<id>/` in the worker's `DESIGNS` table. Those files are cached on request like any other same-origin asset. A new worker copies a design forward only when the previous cache held some of it, and copies its images only if they were already fetched, because `<picture>` fetches one of the alternatives. Everything the worker caches, at install and on a miss, is fetched with `cache: 'no-cache'`. Otherwise a server that sends no `Cache-Control` would let the HTTP cache hand an update the previous build's files. `npm run build:local` adds `data-edition="local"` and copies `character.avif`, `character.webp` and `sweets.json` from `local-art/snow-miku/`. The scenery then adds the sweets to the deck and adds the stage with the character. The public build fails on any raster, `sweets.json` or the edition attribute.
