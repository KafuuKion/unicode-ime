import { graphemes, isWhitespace } from './unicode.js';

export type ZalgoPlacement = 'postfix' | 'prefix' | 'both';
export interface CombiningEffect { readonly id: string; readonly title: string; readonly marks: string; }

const effectData: readonly [string, string, string][] = [
  ['overline','Overline','\u0305'], ['doubleOverline','Double Overline','\u033F'],
  ['longCenter','Long Center','\u0336'], ['shortCenter','Short Center','\u0335'],
  ['shortUnderline','Short Underline','\u0320'], ['underline','Underline','\u0332'],
  ['verticalLine','Vertical Line','\u20D2'], ['doubleVertical','Double Vertical','\u20E6'],
  ['slash','Slash','\u0338'], ['backslash','Backslash','\u20E5'], ['doubleSlash','Double Slash','\u20EB'],
  ['dot','Dot','\u0307'], ['manyDots','Many Dots','\u20DC'], ['underDots','Under Dots','\u20E8'],
  ['smileys','Smileys','\u0306\u0308'], ['overXed','Over Xed','\u033D'],
  ['underXed','Under Xed','\u0353'], ['multiXed','Multi Xed','\u0353\u033D'],
  ['starburst','Starburst','\u0489'], ['understar','Understar','\u0359'], ['overstar','Overstar','\u20F0'],
  ['multistar','Multistar','\u0359\u20F0'], ['capped','Capped','\u1DCD'], ['parens','Parens','\u1ABE'],
  ['boxed','Boxed','\u20DE'], ['roundedBox','Rounded Box','\u20E2'], ['circled','Circled','\u20DD'],
  ['diamonded','Diamonded','\u20DF'], ['disallowed','Disallowed','\u20E0'],
  ['triangled','Triangled','\u20E4'], ['keycap','Keycap','\u20E3'],
];
export const COMBINING_EFFECTS: readonly CombiningEffect[] = effectData.map(([id, title, marks]) => ({ id, title, marks }));

export const ZALGO_MARKS: readonly string[] = Array.from(
  '\u030D\u030E\u0304\u0305\u033F\u0311\u0306\u0310\u0352\u0357\u0351\u0307\u0308\u030A\u0342\u0343' +
  '\u0344\u034A\u034B\u034C\u0303\u0302\u030C\u0350\u0300\u0301\u030B\u030F\u0312\u0313\u0314\u033D' +
  '\u0309\u0363\u0364\u0365\u0366\u0367\u0368\u0369\u036A\u036B\u036C\u036D\u036E\u036F\u0316\u0317' +
  '\u0318\u0319\u031C\u031D\u031E\u031F\u0320\u0324\u0325\u0326\u0329\u032A\u032B\u032C\u032D\u032E' +
  '\u032F\u0330\u0331\u0332\u0333\u0339\u033A\u033B\u033C\u0345\u0347\u0348\u0349\u034D\u034E\u0353' +
  '\u0354\u0355\u0356\u0359\u035A\u0315\u031B\u0340\u0341\u0358\u0321\u0322\u0327\u0328\u0334\u0335' +
  '\u0336\u0337\u0338\u034F\u035C\u035D\u035E\u035F\u0360\u0361\u0362'
);

export function applyCombiningEffect(input: string, marks: string): string {
  return graphemes(input).map(value => value + marks).join('');
}

class Lcg64 {
  private state: bigint;
  constructor(seed: bigint) { this.state = BigInt.asUintN(64, seed); }
  next(): bigint {
    this.state = BigInt.asUintN(64, this.state * 6364136223846793005n + 1n);
    return this.state;
  }
}

export function applyZalgo(input: string, count: number, placement: ZalgoPlacement, skipWhitespace: boolean, seed: bigint): string {
  const markCount = Math.min(Math.max(Math.trunc(count), 0), 15);
  if (markCount === 0) return input;
  const generator = new Lcg64(seed);
  const marks = (): string => Array.from({ length: markCount }, () => {
    const index = Number(generator.next() % BigInt(ZALGO_MARKS.length));
    return ZALGO_MARKS[index] ?? '';
  }).join('');
  return graphemes(input).map(value => {
    if (skipWhitespace && isWhitespace(value)) return value;
    const before = placement === 'prefix' || placement === 'both' ? marks() : '';
    const after = placement === 'postfix' || placement === 'both' ? marks() : '';
    return before + value + after;
  }).join('');
}
