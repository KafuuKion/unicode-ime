import { decodeBraille, encodeBraille } from './braille.js';
import { applyCombiningEffect, applyZalgo, type ZalgoPlacement } from './combining.js';
import { applyKanaMark, type DakutenCategory } from './dakuten.js';
import { decodeIDN, encodeIDN } from './idn.js';
import { interleave, type InterleavePosition } from './interleave.js';
import { toHalfwidthKatakana } from './katakana.js';
import { decodePercent, encodePercent } from './percent.js';
import { transformFraction, type FractionStyle } from './fractions.js';

export type TransformationId = 'dakuten'|'handakuten'|'halfwidthKatakana'|'interleave'|'zalgo'|'fixedOverlay'|'percentEncode'|'percentDecode'|'fractionSuperSubscript'|'fractionPlainSlash'|'fractionNumerator'|'fractionDenominator'|'fractionVulgar'|'idnEncode'|'idnDecode'|'brailleEncode'|'brailleDecode';
export interface TransformationDescriptor { readonly id: TransformationId; readonly title: string; readonly detail: string; readonly group: string; }

export const TRANSFORMATIONS: readonly TransformationDescriptor[] = [
  {id:'dakuten',title:'Dakuten',detail:'Append U+3099 to selected grapheme categories',group:'Dakuten and handakuten'},
  {id:'handakuten',title:'Handakuten',detail:'Append U+309A to selected grapheme categories',group:'Dakuten and handakuten'},
  {id:'halfwidthKatakana',title:'Half-Width Katakana',detail:'Convert supported Katakana to half-width forms',group:'Half-width Katakana'},
  {id:'interleave',title:'Interleave',detail:'Insert, replace, or remove whitespace and dash characters',group:'Interleave'},
  {id:'zalgo',title:'Zalgo',detail:'Stable seeded combining marks',group:'Zalgo and fixed overlays'},
  {id:'fixedOverlay',title:'Fixed Overlay',detail:'Append one cataloged overlay to every grapheme',group:'Zalgo and fixed overlays'},
  {id:'percentEncode',title:'URL Percent Encode',detail:'Encode non-ASCII UTF-8 bytes',group:'Percent encoding'},
  {id:'percentDecode',title:'URL Percent Decode',detail:'Decode embedded percent-byte runs',group:'Percent encoding'},
  {id:'fractionSuperSubscript',title:'Super/Subscript Fraction',detail:'Superscript numerator and subscript denominator',group:'Fractions'},
  {id:'fractionPlainSlash',title:'Spaced Plain Slash',detail:'One space on each side of the slash',group:'Fractions'},
  {id:'fractionNumerator',title:'Numerator Only',detail:'Superscript numerator component',group:'Fractions'},
  {id:'fractionDenominator',title:'Denominator Only',detail:'Subscript denominator component',group:'Fractions'},
  {id:'fractionVulgar',title:'Vulgar Fraction',detail:'Use one precomposed fraction when available',group:'Fractions'},
  {id:'idnEncode',title:'IDN Encode',detail:'Convert a Unicode domain to validated A-labels',group:'IDN/Punycode'},
  {id:'idnDecode',title:'IDN Decode',detail:'Convert validated A-labels to Unicode',group:'IDN/Punycode'},
  {id:'brailleEncode',title:'Encode',detail:'English text to six-dot Unicode Braille',group:'Six-dot Braille'},
  {id:'brailleDecode',title:'Decode',detail:'Six-dot Unicode Braille to English text',group:'Six-dot Braille'},
];

export interface OperationOptions {
  readonly interleaveSeparator: string;
  readonly interleavePosition: InterleavePosition;
  readonly zalgoCount: number;
  readonly zalgoPlacement: ZalgoPlacement;
  readonly zalgoSkipWhitespace: boolean;
  readonly zalgoSeed: bigint;
  readonly overlayMarks: string;
  readonly dakutenCategories: ReadonlySet<DakutenCategory>;
}

const fractionStyles: Partial<Record<TransformationId, FractionStyle>> = {
  fractionSuperSubscript:'superSubscript', fractionPlainSlash:'plainSlash',
  fractionNumerator:'numerator', fractionDenominator:'denominator', fractionVulgar:'vulgar',
};

export function applyTransformation(input: string, id: TransformationId, options: OperationOptions): string {
  const fraction = fractionStyles[id];
  if (fraction) return transformFraction(input, fraction);
  switch (id) {
    case 'dakuten': return applyKanaMark(input,'dakuten',options.dakutenCategories);
    case 'handakuten': return applyKanaMark(input,'handakuten',options.dakutenCategories);
    case 'halfwidthKatakana': return toHalfwidthKatakana(input);
    case 'interleave': return interleave(input,options.interleaveSeparator,options.interleavePosition);
    case 'zalgo': return applyZalgo(input,options.zalgoCount,options.zalgoPlacement,options.zalgoSkipWhitespace,options.zalgoSeed);
    case 'fixedOverlay': return applyCombiningEffect(input,options.overlayMarks);
    case 'percentEncode': return encodePercent(input);
    case 'percentDecode': return decodePercent(input);
    case 'idnEncode': return encodeIDN(input);
    case 'idnDecode': return decodeIDN(input);
    case 'brailleEncode': return encodeBraille(input);
    case 'brailleDecode': return decodeBraille(input);
    case 'fractionSuperSubscript': case 'fractionPlainSlash': case 'fractionNumerator': case 'fractionDenominator': case 'fractionVulgar': return input;
  }
}
