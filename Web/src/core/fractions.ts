export type FractionStyle = 'superSubscript' | 'plainSlash' | 'numerator' | 'denominator' | 'vulgar';

const superscript: Readonly<Record<string, string>> = Object.freeze({
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵',
  '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻',
});
const subscript: Readonly<Record<string, string>> = Object.freeze({
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅',
  '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋',
});
const vulgar: Readonly<Record<string, string>> = Object.freeze({
  '0/3': '↉', '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾',
  '1/5': '⅕', '2/5': '⅖', '3/5': '⅗', '4/5': '⅘', '1/6': '⅙', '5/6': '⅚',
  '1/7': '⅐', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞',
  '1/9': '⅑', '1/10': '⅒',
});

function parts(input: string): readonly [string, string] | null {
  const values = input.trim().split('/');
  if (values.length !== 2) return null;
  const numerator = values[0]?.trim() ?? '';
  const denominator = values[1]?.trim() ?? '';
  if (!/^[+-]?\d+$/.test(numerator) || !/^[+-]?\d+$/.test(denominator)) return null;
  return [numerator, denominator];
}

function map(value: string, table: Readonly<Record<string, string>>): string {
  return Array.from(value, character => table[character] ?? character).join('');
}

export function transformFraction(input: string, style: FractionStyle): string {
  const parsed = parts(input);
  if (!parsed) return input;
  const [numerator, denominator] = parsed;
  switch (style) {
    case 'superSubscript': return `${map(numerator, superscript)}⁄${map(denominator, subscript)}`;
    case 'plainSlash': return `${numerator} / ${denominator}`;
    case 'numerator': return map(numerator, superscript);
    case 'denominator': return map(denominator, subscript);
    case 'vulgar': return vulgar[`${numerator}/${denominator}`] ?? input;
  }
}
