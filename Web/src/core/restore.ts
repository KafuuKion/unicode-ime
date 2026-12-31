import { COMBINING_EFFECTS, ZALGO_MARKS } from './combining.js';
import { styleTable, TEXT_STYLES, type TextStyleId } from './textStyles.js';
import { graphemes } from './unicode.js';

export type RestoreSource = 'auto' | 'marks' | TextStyleId;
type Inverse = Map<string, string>;
const exact = new Map<TextStyleId, Inverse>();
const automatic: Inverse = new Map();
// These styles borrow real letters from other writing systems. Only infer them
// from a run of matching glyphs, never from an isolated accent or CJK character.
const contextual: TextStyleId[] = ['acute', 'rockDots', 'stroked', 'cjkThai', 'curvy1', 'curvy2',
  'curvy3', 'fauxCyrillic', 'fauxEthiopic', 'inverted', 'reversed'];
const capital = new Set<TextStyleId>(['squared','negativeSquared','negativeCircled','regionalIndicator']);
for (const {id} of TEXT_STYLES) {
  const inverse: Inverse = new Map();
  for (const [offset, glyph] of styleTable(id).entries()) {
    const original = String.fromCharCode(32 + offset);
    // When cases share one glyph, choose the case suggested by the display alphabet.
    if (!inverse.has(glyph) || original === glyph || (!capital.has(id) && /^[a-z]$/.test(original))) {
      inverse.set(glyph, original);
    }
  }
  exact.set(id, inverse);
  if (!contextual.includes(id) && !id.endsWith('Backwards')) {
    for (const [glyph, plain] of inverse) {
      if (glyph !== plain && glyph.codePointAt(0)! > 127) automatic.set(glyph, plain);
    }
  }
}

// The mathematical italic and regular script alphabets have gaps filled by letterlike symbols.
// Limit compatibility folding to typographic blocks so units, CJK and ligatures survive.
const typographic = /[\u{1D400}-\u{1D7FF}ℂℊℋℌℍℎℐℑℒℓℕℙℚℛℜℝℤℨℬℭℯℰℱℳℴ⓪\uff01-\uff5e\u3000]/u;
const decoration = new Set(COMBINING_EFFECTS.flatMap(effect => [...effect.marks]));
const marks = new Set([...ZALGO_MARKS, ...decoration]);
const nonASCII = /[^\x00-\x7f]/u;

function removeMarks(text: string, force: boolean): string {
  // Preserve emoji variation selectors and keycaps. A single normal combining
  // accent stays intact unless the user explicitly selects the marks operation.
  return text.replace(/[\u0300-\u036f\u0489\u1abe\u1dcd\u20d0-\u20ff]+/gu, (run: string, at: number) => {
    const base = text[at - 1] ?? '';
    if (run.startsWith('\u20e3') && (base === '\ufe0f' || (!force && /[0-9*#]/u.test(base)))) {
      return '\u20e3' + [...run.slice(1)].filter(ch => !marks.has(ch)).join('');
    }
    if (!force && run.length === 1 && (!decoration.has(run) || /[\u0306-\u0308]/u.test(run))) return run;
    return [...run].filter(ch => !marks.has(ch)).join('');
  });
}

function identify(word: string): Inverse | undefined {
  // Only infer a whole alphabet when it explains the word. A forced source
  // remains available for short words and lookalikes like plain ASCII b/d/p/q.
  const letters = new Set<string>();
  let styledLetters = 0;
  for (const ch of word) {
    if (!/\p{L}/u.test(ch)) continue;
    if (nonASCII.test(ch)) styledLetters++;
    letters.add(ch);
  }
  if (styledLetters < 2) return;
  const alphabet = [...letters];
  for (const id of contextual) {
    const inverse = exact.get(id)!;
    if (!alphabet.every(ch => inverse.has(ch))) continue;
    if (id === 'cjkThai' && (!/[\uff65-\uff9f]/u.test(word) || alphabet.every(ch => /[\uff65-\uff9f]/u.test(ch)))) continue;
    return inverse;
  }
}

function plainWord(word: string): string {
  if (!nonASCII.test(word)) return word;
  const inferred = identify(word);
  return word.replace(/(.\p{Variation_Selector})|\p{Regional_Indicator}+|./gu, (ch, variation) => {
    if (variation) return ch;
    if (/\p{Regional_Indicator}/u.test(ch)) {
      // A two-letter flag stays intact, including next to other text or punctuation.
      return ch.length === 4 ? ch : Array.from(ch, letter => automatic.get(letter) ?? letter).join('');
    }
    if (inferred?.has(ch)) return inferred.get(ch)!;
    return automatic.get(ch) ?? (typographic.test(ch) ? ch.normalize('NFKC') : ch);
  });
}

export function restoreText(text: string, source: RestoreSource = 'auto'): string {
  if (source === 'marks') return removeMarks(text, true);
  if (source !== 'auto') {
    const inverse = exact.get(source)!;
    const plain = Array.from(text, ch => inverse.get(ch) ?? ch).join('');
    return source.endsWith('Backwards') ? graphemes(plain).reverse().join('') : plain;
  }
  if (!nonASCII.test(text)) return text;
  return removeMarks(text, false).replace(/[^\s]+/gu, plainWord).replaceAll('\u3000', ' ');
}
