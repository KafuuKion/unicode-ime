import { applyCombiningEffect, applyZalgo, type ZalgoPlacement } from './combining.js';
import { applyKanaMark, type DakutenCategory } from './dakuten.js';
import { interleave, type InterleavePosition } from './interleave.js';
import { transformFraction, type FractionStyle } from './fractions.js';
import { convertHan, type HanRegion } from './han.js';
import { toFullwidth, toHalfwidth, toHiragana, toKatakana } from './width.js';

export type TransformationId = 'dakuten'|'handakuten'|'halfwidth'|'fullwidth'|'hiragana'|'katakana'|'hanConvert'|'interleave'|'zalgo'|'fixedOverlay'|'fractionSuperSubscript'|'fractionPlainSlash'|'fractionNumerator'|'fractionDenominator'|'fractionVulgar';
export type TransformationGroupId = 'kanaMarks'|'width'|'han'|'interleave'|'overlays'|'fractions';
export interface TransformationDescriptor { readonly id: TransformationId; readonly group: TransformationGroupId; }

export const TRANSFORMATIONS: readonly TransformationDescriptor[] = [
  {id:'dakuten',group:'kanaMarks'},
  {id:'handakuten',group:'kanaMarks'},
  {id:'halfwidth',group:'width'},
  {id:'fullwidth',group:'width'},
  {id:'hiragana',group:'width'},
  {id:'katakana',group:'width'},
  {id:'hanConvert',group:'han'},
  {id:'interleave',group:'interleave'},
  {id:'zalgo',group:'overlays'},
  {id:'fixedOverlay',group:'overlays'},
  {id:'fractionSuperSubscript',group:'fractions'},
  {id:'fractionPlainSlash',group:'fractions'},
  {id:'fractionNumerator',group:'fractions'},
  {id:'fractionDenominator',group:'fractions'},
  {id:'fractionVulgar',group:'fractions'},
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
  readonly hanFrom: HanRegion;
  readonly hanTo: HanRegion;
  readonly hanRegionalTerms: boolean;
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
    case 'halfwidth': return toHalfwidth(input);
    case 'fullwidth': return toFullwidth(input);
    case 'hiragana': return toHiragana(input);
    case 'katakana': return toKatakana(input);
    case 'hanConvert': return convertHan(input,options.hanFrom,options.hanTo,options.hanRegionalTerms);
    case 'interleave': return interleave(input,options.interleaveSeparator,options.interleavePosition);
    case 'zalgo': return applyZalgo(input,options.zalgoCount,options.zalgoPlacement,options.zalgoSkipWhitespace,options.zalgoSeed);
    case 'fixedOverlay': return applyCombiningEffect(input,options.overlayMarks);
    case 'fractionSuperSubscript': case 'fractionPlainSlash': case 'fractionNumerator': case 'fractionDenominator': case 'fractionVulgar': return input;
  }
}
