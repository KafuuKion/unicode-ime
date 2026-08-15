import { graphemes, isEmojiGrapheme, isPunctuationOrSymbol, isWhitespace } from './unicode.js';

export type DakutenCategory = 'lettersKanaHanNumbers' | 'punctuationAndSymbols' | 'emoji' | 'whitespace';
export const DEFAULT_DAKUTEN_CATEGORIES: ReadonlySet<DakutenCategory> = new Set([
  'lettersKanaHanNumbers', 'punctuationAndSymbols', 'emoji',
]);

function category(value: string): DakutenCategory {
  if (isWhitespace(value)) return 'whitespace';
  if (isEmojiGrapheme(value)) return 'emoji';
  if (isPunctuationOrSymbol(value)) return 'punctuationAndSymbols';
  return 'lettersKanaHanNumbers';
}

export function applyKanaMark(input: string, mark: 'dakuten' | 'handakuten', categories: ReadonlySet<DakutenCategory>): string {
  const scalar = mark === 'dakuten' ? '\u3099' : '\u309A';
  return graphemes(input).map(value => value + (categories.has(category(value)) ? scalar : '')).join('');
}
