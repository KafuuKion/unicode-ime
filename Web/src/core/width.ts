// Width and Kana conversions. Width pairs are the Unicode <narrow>/<wide> compatibility mappings. A voicing
// mark after a half-width Katakana letter is part of that letter, so it travels as the combining
// U+3099/U+309A (composing where Unicode has a precomposed form); a voicing mark standing on its own is a
// character in its own right, so it trades the half-width ﾞﾟ and the spacing ゛゜ for each other.
const DAKUTEN = '゙';
const HANDAKUTEN = '゚';

const toNarrow = new Map<string, string>();
const toWide = new Map<string, string>();
function pair(narrow: string, wide: string): void {
  toNarrow.set(wide, narrow);
  toWide.set(narrow, wide);
}

// [narrow, wide, length] runs outside Japanese punctuation and Katakana.
const RUNS: readonly (readonly [number, number, number])[] = [
  [0x0020, 0x3000, 1], [0x0021, 0xff01, 94], [0x00a2, 0xffe0, 2], [0x00a5, 0xffe5, 1], [0x00a6, 0xffe4, 1],
  [0x00ac, 0xffe2, 1], [0x00af, 0xffe3, 1], [0x20a9, 0xffe6, 1], [0x2985, 0xff5f, 2],
  [0xffa0, 0x3164, 1], [0xffa1, 0x3131, 30], [0xffc2, 0x314f, 6], [0xffca, 0x3155, 6], [0xffd2, 0x315b, 6],
  [0xffda, 0x3161, 3], [0xffe8, 0x2502, 1], [0xffe9, 0x2190, 4], [0xffed, 0x25a0, 1], [0xffee, 0x25cb, 1],
];
for (const [narrow, wide, length] of RUNS) {
  for (let index = 0; index < length; index += 1) pair(String.fromCodePoint(narrow + index), String.fromCodePoint(wide + index));
}
const wideKana = Array.from('。「」、・ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン');
const narrowKana = Array.from('｡｢｣､･ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ');
for (let index = 0; index < wideKana.length; index += 1) pair(narrowKana[index] ?? '', wideKana[index] ?? '');
// Standalone voicing marks: Unicode decomposes ﾞﾟ to the combining marks, but on their own they read as ゛゜.
pair('ﾞ', '゛');
pair('ﾟ', '゜');

// Small Kana outside the main blocks: small ko, wi, we, wo.
const smallHiragana = [0x1b132, 0x1b150, 0x1b151, 0x1b152];
const smallKatakana = [0x1b155, 0x1b164, 0x1b165, 0x1b166];

function code(scalar: string): number { return scalar.codePointAt(0) ?? 0; }

/** A single half-width Katakana letter or prolonged sound mark: the scalars a voicing mark can follow. */
function isNarrowKana(scalar: string): boolean { return scalar.length === 1 && code(scalar) >= 0xff66 && code(scalar) <= 0xff9d; }

/** The combining mark any half-width, spacing or combining voicing mark stands for. */
function voicing(scalar: string): string | null {
  if (scalar === 'ﾞ' || scalar === '゛' || scalar === DAKUTEN) return DAKUTEN;
  if (scalar === 'ﾟ' || scalar === '゜' || scalar === HANDAKUTEN) return HANDAKUTEN;
  return null;
}

/**
 * The combining mark `next` lends to the letter before it. Every voicing form belongs to a half-width
 * Katakana letter; after anything else only a combining mark does, and a spacing mark stays standalone.
 */
function markAfter(letter: string, next: string): string | null {
  const mark = voicing(next);
  return isNarrowKana(letter) || mark === next ? mark : null;
}

/** A precomposed voiced Katakana letter as its half-width base and combining mark, when that base exists. */
function splitVoiced(scalar: string): string | null {
  if (code(scalar) < 0x30a1 || code(scalar) > 0x30fe) return null;
  const [base = '', mark = ''] = Array.from(scalar.normalize('NFD'));
  const narrow = toNarrow.get(base);
  return narrow !== undefined && (mark === DAKUTEN || mark === HANDAKUTEN) ? narrow + mark : null;
}

/**
 * Converts each scalar. A voicing mark that belongs to a letter `joins` accepts composes with the converted
 * letter wherever Unicode has a precomposed form, so ｶﾞ widens to ガ rather than カ followed by a mark.
 */
function convertKana(input: string, convert: (scalar: string) => string, joins: (scalar: string) => boolean): string {
  const scalars = Array.from(input);
  let output = '';
  for (let index = 0; index < scalars.length; index += 1) {
    const scalar = scalars[index] ?? '';
    const mark = joins(scalar) ? markAfter(scalar, scalars[index + 1] ?? '') : null;
    if (mark === null) {
      output += convert(scalar);
    } else {
      output += (convert(scalar) + mark).normalize('NFC');
      index += 1;
    }
  }
  return output;
}

/**
 * Every scalar with a half-width form takes it. Voiced Katakana become a half-width base plus a combining
 * mark, and so does any voicing mark that lands after a half-width letter; a standalone ゛゜ becomes ﾞﾟ.
 */
export function toHalfwidth(input: string): string {
  let output = '';
  let afterKana = false;
  for (const scalar of input) {
    const narrow = (afterKana ? voicing(scalar) : null) ?? toNarrow.get(scalar) ?? splitVoiced(scalar) ?? scalar;
    output += narrow;
    afterKana = isNarrowKana(narrow);
  }
  return output;
}

/** Every scalar with a full-width form takes it, the exact reverse of `toHalfwidth`. */
export function toFullwidth(input: string): string {
  return convertKana(input, scalar => toWide.get(scalar) ?? scalar, isNarrowKana);
}

function hiragana(scalar: string): string {
  const value = code(scalar);
  if ((value >= 0x30a1 && value <= 0x30f6) || value === 0x30fd || value === 0x30fe) return String.fromCodePoint(value - 0x60);
  // ヷヸヹヺ have no precomposed Hiragana, so they become わゐゑを with a combining dakuten.
  if (value >= 0x30f7 && value <= 0x30fa) return String.fromCodePoint(value - 0x68) + DAKUTEN;
  const small = smallKatakana.indexOf(value);
  return small >= 0 ? String.fromCodePoint(smallHiragana[small] ?? value) : scalar;
}

function katakana(scalar: string): string {
  const value = code(scalar);
  if ((value >= 0x3041 && value <= 0x3096) || value === 0x309d || value === 0x309e) return String.fromCodePoint(value + 0x60);
  const small = smallHiragana.indexOf(value);
  return small >= 0 ? String.fromCodePoint(smallKatakana[small] ?? value) : scalar;
}

/** Katakana, full- or half-width, become Hiragana; everything else, standalone voicing marks included, stays. */
export function toHiragana(input: string): string {
  const convert = (scalar: string): string => hiragana(isNarrowKana(scalar) ? toWide.get(scalar) ?? scalar : scalar);
  return convertKana(input, convert, scalar => convert(scalar) !== scalar);
}

/** Hiragana become full-width Katakana; everything else is left as it is. */
export function toKatakana(input: string): string {
  return convertKana(input, katakana, scalar => katakana(scalar) !== scalar);
}
