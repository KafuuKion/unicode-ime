import { utf8Length } from '../core/unicode.js';

// Drafts live outside the preferences object so settings changes cannot write a partial edit.
export const DEFAULT_DRAFT = 'Unicode IME';
export const DRAFT_LIMIT = 1024;
const key = 'unicode-ime.draft.v1';

/** Let TextDecoder strip exactly one signature, preserving a literal U+FEFF after it. */
export function decodeTextFile(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
    : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding, { fatal: true }).decode(bytes);
}

function fits(text: string): boolean {
  return text.length <= DRAFT_LIMIT && utf8Length(text) <= DRAFT_LIMIT;
}

export function loadDraft(): string {
  try {
    const text = localStorage.getItem(key);
    return text && fits(text) ? text : DEFAULT_DRAFT;
  } catch { return DEFAULT_DRAFT; }
}

export function saveDraft(text: string): void {
  try {
    if (text && fits(text)) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
  } catch { /* Private browsing and quota limits must not interrupt editing. */ }
}
