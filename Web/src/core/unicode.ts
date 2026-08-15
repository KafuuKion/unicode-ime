let segmenter: Intl.Segmenter | null = null;

export function graphemes(input: string): string[] {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return Array.from(segmenter.segment(input), ({ segment }) => segment);
}

export function codePoints(input: string): string[] {
  return Array.from(input);
}

export function isWhitespace(value: string): boolean {
  return /^\p{White_Space}+$/u.test(value);
}

export function isWordLike(value: string): boolean {
  return value === '_' || /[\p{L}\p{N}]/u.test(value);
}

export function isPunctuationOrSymbol(value: string): boolean {
  return /[\p{P}\p{S}]/u.test(value);
}

export function isEmojiGrapheme(value: string): boolean {
  const points = Array.from(value, character => character.codePointAt(0) ?? 0);
  if (/\p{Emoji_Presentation}/u.test(value)) return true;
  if ((value.includes('\u200D') || value.includes('\uFE0F')) && /\p{Emoji}/u.test(value)) return true;
  if (value.includes('\u20E3')) return true;
  return points.length >= 2 && points.every(point => point >= 0x1f1e6 && point <= 0x1f1ff);
}

export function scalarHex(value: number, minimumWidth = 0): string {
  return value.toString(16).toUpperCase().padStart(minimumWidth, '0');
}

export function scalarFrom(value: number): string | null {
  if (value < 0 || value > 0x10ffff || (value >= 0xd800 && value <= 0xdfff)) return null;
  return String.fromCodePoint(value);
}

export function utf8Length(input: string): number {
  return new TextEncoder().encode(input).length;
}
