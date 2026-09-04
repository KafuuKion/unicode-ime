# Unicode IME Web Decisions

## Accepted product boundary

- Rebuild the native host as a responsive web/PWA.
- Do not attempt to make the webpage an iOS system keyboard.
- Preserve the native project for future signed distribution.
- Users move results to other apps through explicit copy/paste.

## Static Cloudflare Pages deployment

Use Cloudflare Pages for public static hosting. Do not add Pages Functions, Workers, KV, D1, R2, authentication code, identity allowlists, or transformation APIs.

Reason: all requested processing is deterministic and local; a server adds cost, privacy exposure, and operational work without product value.

## TypeScript port instead of Swift WebAssembly

Port `UnicodeCore` host transformations to TypeScript.

Rejected: Swift WebAssembly for v1 because Foundation/NaturalLanguage compatibility, runtime size, JavaScript bridging, specialized tooling, and browser debugging would outweigh code-sharing benefits. Keyboard-only planner and Option-layer code are not part of the web host.

## Native DOM instead of a UI framework

Use strict TypeScript, semantic HTML, and DOM APIs with no runtime UI dependency.

Reason: the application has one editor and three deterministic panels. A framework is not needed to keep this state coherent, and a zero-runtime-dependency static app is simpler to audit and host. TypeScript is the only pinned development dependency.

## Browser Unicode primitives

- `Intl.Segmenter` is the required grapheme implementation.
- `for...of`/`Array.from` performs code-point iteration.
- `TextEncoder` and fatal `TextDecoder` perform UTF-8 conversion.
- Textarea selection uses UTF-16 offsets.

Rejected: code-unit reversal, regex-only grapheme approximation, URI encoding helpers for percent conversion, and normalization of style input because each changes reachable native behavior.

## IDN strategy

Port RFC 3492 Punycode and explicit DNS/canonical validation. Use browser URL host conversion only for nontransitional UTS #46 ToASCII behavior, then validate and round-trip A-labels locally.

Rejected: bare legacy Punycode without UTS #46 and server-side IDN conversion.

## Persistence

Persist preferences only in `localStorage`. Keep drafts, selections, clipboard/import content, results, Zalgo seed, and undo history in memory.

Rejected: IndexedDB or cloud synchronization because the current preference set is small and no cross-device account system is requested.

## Clipboard behavior

Use explicit Read Clipboard, Copy, and browser paste actions. Do not reproduce native launch/return clipboard reads.

Reason: browsers require HTTPS, permission, and usually transient user activation. A visibility event does not grant clipboard access.

## File encodings

Support UTF-8 plus BOM-declared UTF-16LE and UTF-16BE. Reject other encodings clearly.

Rejected: claiming parity with Foundation's broad automatic encoding detection without adding a real encoding-detection dependency.

## Undo and redo

Use one application-owned history shared by all sections. Do not rely on browser-native undo for script-driven replacements.

## Offline scope

Cache the public static application shell after a successful load. Offline reload is available only after the browser has cached the deployed assets.

## Public access

The production Pages site is intentionally public. Do not add application accounts, passwords, tokens, identity allowlists, or Cloudflare Access as a project requirement.

## Toolchain

Use current Node 24 LTS for local/Cloudflare builds and pin the exact TypeScript package version. The current development machine has no Node runtime, so validation may use a temporary Node distribution outside the repository; no system-wide installation is required.

## Repository privacy boundary

Treat repository access by Cloudflare and other source, build, or deployment services as disclosure beyond the local machine, even while the repository remains private.

Keep personal contact details, local account names, home-directory paths, machine identifiers, IDE user data, and credentials out of tracked files and commit metadata. Preserve the author display name and required Apple team, bundle, and app-group identifiers. Use a non-routable commit email and `Developer` in generated source headers.

Enforce this boundary with the tracked repository privacy checker and pre-commit hook. Run the full tracked-file scan again before connecting the repository to an external service.

## Compact mobile interaction and overlay policy

Treat the compact navigation shelf and page-top history toolbar as persistent application chrome. They remain above Full Result and Settings and retain their original actions while either surface is open. Full Result therefore uses a non-modal dialog with an owned scrim rather than `showModal()`, whose browser top layer would make lower navigation non-interactive. Settings is layered above Full Result but preserves it underneath.

Anchor bottom floating surfaces to observed shelf geometry, iPhone safe areas, and the visual viewport. Re-synchronize fixed layout on foreground return and viewport lifecycle changes. Do not replay the Results entrance when derived output changes.

For installed compact touch layouts, disable pinch and double-tap page zoom to prevent accidental shell scaling. Preserve large-text behavior, system accessibility settings, and desktop browser zoom.

## Shipped Glass application shell

Use one app-wide progressive Liquid Glass language with `#35c7c3` as the shared accent, magenta for Clear, and danger red only for errors. Apply it to navigation, cards/editor controls, Results, Settings, dialogs/notices, and action buttons; retain opaque reduced-transparency, unsupported-filter, and forced-colors fallbacks. Persist a System/Light/Dark theme choice locally.

At compact width, use one four-item bottom shelf: the three feature sections in a grouped selector plus a separate Settings action. At wide width, keep the persistent sidebar and expose the same shell-level Settings panel. Rejected: repeating Settings inside each editor or reducing mobile navigation to three items with no direct Settings access.

## Shipped file-import surface

Keep paste and drag/drop import, including size confirmation and local decoding, but do not present a formal file-picker control in the Web UI. Rejected: retaining the earlier mobile picker requirement after the approved production design removed it.

## Deployment-derived service-worker versioning

Inject the deployment identifier into the built service-worker script and cache namespace, and register it with `updateViaCache: 'none'`. Cloudflare Pages supplies its commit SHA; other builds use an available GitHub SHA or a unique build identifier. This makes every deployed shell revision discoverable without a manual cache-version edit while preserving explicit Update Now activation.

Rejected: a fixed cache version, because HTML/CSS/module-only deployments leave the worker byte-identical and make the PWA incorrectly report that it is current while serving its old cache. Also rejected: immediate worker activation, because it can discard the in-memory draft.

## PWA update activation

Persist a default-on automatic-update preference and also provide a manual check. Checks may run after service-worker registration and when the app returns online or visible, but a replacement worker remains waiting until an explicit Update Now action posts `SKIP_WAITING`; reload follows `controllerchange`. Rejected: immediate activation/reload after a background check because it can discard the current in-memory draft without a user decision.

## Compact shelf and Settings follow-up

Clamp negative visual-viewport top offsets before deriving bottom occlusion so iOS rubber-band overscroll cannot lift the fixed shelf or Results dock. Keep visual-viewport resize handling for real viewport contraction such as the software keyboard.

Treat section and Settings controls as one navigation system: section taps close Settings before performing their existing switch or repeat-tap Scroll to Top action, while the Settings control toggles its panel. Keep theme labels explicitly above the moving theme bubble, move the compact section bubble upward by two CSS pixels, remove catalog count badges, and redistribute the Options panel's outer margin by four pixels downward without changing its total vertical footprint.

## Dark resume startup background

Use two complementary startup backgrounds. The document head restores the saved theme synchronously and immediately follows it with minimal inline `html`/`body` background CSS, before the external stylesheet. The manifest uses the shipped dark canvas `#141b1b` as its single process-relaunch fallback because a bright flash is substantially more disruptive in a dark iPhone environment and manifest `background_color` cannot vary with the saved in-app theme.

Keep the full palette in the external stylesheet and do not add device-specific Apple startup images unless target-iPhone testing proves the two-layer fix insufficient. Device-sized launch images multiply maintenance and are not justified before that reachable fallback is observed.

## Adaptive status bar over translucent full-screen drawing

Use one runtime-updated `theme-color` tied to the resolved App theme, and make the page's top gradient begin at the same canvas color. Keep the normal non-translucent iPhone status-bar mode.

Rejected: `apple-mobile-web-app-status-bar-style=black-translucent`. It can place CSS below the status bar, but iOS commonly keeps light status icons, forcing the Light theme's top region to remain dark and weakening reliable Light/Dark adaptation. The selected approach preserves icon contrast and removes the visible boundary, while explicitly treating the status-bar pixels as an iOS-owned solid continuation rather than claiming a true CSS-painted gradient there.
