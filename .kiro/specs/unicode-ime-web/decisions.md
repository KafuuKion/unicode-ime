# Unicode IME Web Decisions

## Accepted product boundary

- Rebuild the native host as a responsive web/PWA.
- Do not attempt to make the webpage an iOS system keyboard.
- Preserve the native project for future signed distribution.
- Users move results to other apps through explicit copy/paste.

## Static Cloudflare Pages deployment

Use Cloudflare Pages for static hosting. Do not add Pages Functions, Workers, KV, D1, R2, authentication code, or transformation APIs. Cloudflare Access provides the external allowlist for the owner and friends.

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

Cache the static application shell after a successful load. Do not claim guaranteed offline authentication through Cloudflare Access.

## Access control

Keep allowed identities out of source. Configure Cloudflare Access policies during deployment. The static app contains no password, token, secret, or user list.

## Toolchain

Use current Node 24 LTS for local/Cloudflare builds and pin the exact TypeScript package version. The current development machine has no Node runtime, so validation may use a temporary Node distribution outside the repository; no system-wide installation is required.

## Repository privacy boundary

Treat repository access by Cloudflare and other source, build, or deployment services as disclosure beyond the local machine, even while the repository remains private.

Keep personal contact details, local account names, home-directory paths, machine identifiers, IDE user data, and credentials out of tracked files and commit metadata. Preserve the author display name and required Apple team, bundle, and app-group identifiers. Use a non-routable commit email and `Developer` in generated source headers.

Enforce this boundary with the tracked repository privacy checker and pre-commit hook. Run the full tracked-file scan again before connecting the repository to an external service.
