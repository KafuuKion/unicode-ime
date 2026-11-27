import { graphemes, isWhitespace, isWordLike, scalarHex } from './unicode.js';

export type InterleavePosition = 'betweenAll' | 'replaceWhitespace' | 'wordBoundaries' | 'replaceHyphenMinus' | 'removeExisting';
export interface InterleaveCharacter { readonly id: string; readonly title: string; readonly value: string | null; }

const entries: readonly [string, string, number | null][] = [
  ['none', 'None', null], ['lf', 'Line Feed', 0x000a], ['vtab', 'Vertical Tab', 0x000b],
  ['ff', 'Form Feed', 0x000c], ['ideograph', 'Ideographic Space', 0x3000],
  ['cr', 'Carriage Return', 0x000d], ['nel', 'Next Line', 0x0085],
  ['nbsp', 'No-Break Space', 0x00a0], ['space', 'Space', 0x0020],
  ['nquad', 'En Quad', 0x2000], ['mquad', 'Em Quad', 0x2001], ['em', 'En Space', 0x2002],
  ['en', 'Em Space', 0x2003], ['em3', 'Three-Per-Em Space', 0x2004],
  ['em4', 'Four-Per-Em Space', 0x2005], ['em6', 'Six-Per-Em Space', 0x2006],
  ['figure', 'Figure Space', 0x2007], ['punct', 'Punctuation Space', 0x2008],
  ['thin', 'Thin Space', 0x2009], ['hair', 'Hair Space', 0x200a],
  ['zws', 'Zero Width Space', 0x200b], ['zwnj', 'Zero Width Non-Joiner', 0x200c],
  ['zwj', 'Zero Width Joiner', 0x200d], ['line', 'Line Separator', 0x2028],
  ['para', 'Paragraph Separator', 0x2029], ['nnbsp', 'Narrow No-Break Space', 0x202f],
  ['math', 'Medium Mathematical Space', 0x205f], ['wj', 'Word Joiner', 0x2060],
  ['tab', 'Character Tabulation', 0x0009], ['braille', 'Braille Pattern Blank', 0x2800],
  ['ogham', 'Ogham Space Mark', 0x1680], ['mongolian', 'Mongolian Vowel Separator', 0x180e],
  ['tag', 'Tag Space', 0xe0020], ['heavy-minus', 'Heavy Minus Sign', 0x2796],
  ['2em-dash', 'Two-Em Dash', 0x2e3a], ['3em-dash', 'Three-Em Dash', 0x2e3b],
  ['left-upturn-dash', 'Dash with Left Upturn', 0x2e43], ['wave-dash', 'Wave Dash', 0x301c],
  ['wavy-dash', 'Wavy Dash', 0x3030], ['hyphen-minus', 'Hyphen-Minus', 0x002d],
  ['vertical-em-dash', 'Vertical Em Dash', 0xfe31], ['vertical-en-dash', 'Vertical En Dash', 0xfe32],
  ['dash-overline', 'Dashed Overline', 0xfe49], ['dash-lowline', 'Dashed Low Line', 0xfe4d],
  ['small-em-dash', 'Small Em Dash', 0xfe58], ['small-hyphen-minus', 'Small Hyphen-Minus', 0xfe63],
  ['fw-hyphen-minus', 'Fullwidth Hyphen-Minus', 0xff0d], ['figure-dash', 'Figure Dash', 0x2012],
  ['en-dash', 'En Dash', 0x2013], ['em-dash', 'Em Dash', 0x2014],
  ['swung-dash', 'Swung Dash', 0x2053], ['minus-sign', 'Minus Sign', 0x2212],
  ['circle-dash', 'Circled Dash', 0x229d], ['tag-hyphen-minus', 'Tag Hyphen-Minus', 0xe002d],
  ['ocr-dash', 'OCR Dash', 0x2448], ['custom', 'Custom', -1],
];

export const INTERLEAVE_CHARACTERS: readonly InterleaveCharacter[] = entries.map(([id, title, scalar]) => ({
  id, title, value: scalar === -1 ? null : scalar === null ? '' : String.fromCodePoint(scalar),
}));

export function interleaveDisplay(item: InterleaveCharacter): string {
  if (item.id === 'none') return '∅';
  if (item.id === 'custom') return '…';
  if (item.value === null) return '';
  const invisible = ['lf','vtab','ff','cr','nel','zws','zwnj','zwj','line','para','wj','tab','mongolian','tag','tag-hyphen-minus'];
  if (invisible.includes(item.id)) return Array.from(item.value, value => `U+${scalarHex(value.codePointAt(0) ?? 0, 4)}`).join(' ');
  return isWhitespace(item.value) ? `⟦${item.value}⟧` : item.value;
}

export function interleave(input: string, separator: string, position: InterleavePosition): string {
  switch (position) {
    case 'betweenAll': return separator ? graphemes(input).join(separator) : input;
    case 'replaceWhitespace': return graphemes(input).map(value => isWhitespace(value) ? separator : value).join('');
    case 'wordBoundaries': {
      if (!separator || !input) return input;
      const parts = graphemes(input);
      return parts.map((value, index) => index > 0 && isWordLike(parts[index - 1] ?? '') !== isWordLike(value)
        ? separator + value : value).join('');
    }
    case 'replaceHyphenMinus': return input.replaceAll('-', () => separator);
    case 'removeExisting': return separator ? input.replaceAll(separator, '') : graphemes(input).filter(value => !isWhitespace(value)).join('');
  }
}
