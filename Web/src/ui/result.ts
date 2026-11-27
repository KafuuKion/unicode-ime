// Pure result computation shared by the catalog previews, the results dock, and Full Result.
import { COMBINING_EFFECTS } from '../core/combining.js';
import { decodeEscapes, encodeEscapes } from '../core/escapes.js';
import type { HanRegion } from '../core/han.js';
import { INTERLEAVE_CHARACTERS } from '../core/interleave.js';
import { applyTransformation, type OperationOptions } from '../core/operations.js';
import { ConversionError } from '../core/percent.js';
import { tagScalarCount } from '../core/tag.js';
import { transformTextStyle, type TextStyleId } from '../core/textStyles.js';
import { conversionErrorMessage, escapeIssueMessage, messages, type LocaleId } from '../localization.js';
import type { AppModel, HanDictionaryStatus } from '../state/model.js';

export interface Result {
  readonly output: string;
  /** Name of the operation that produced the output, e.g. "Sans Bold" or "Encode". */
  readonly operation: string;
  readonly scope: 'selection' | 'entireInput';
  readonly error: string | null;
  readonly issues: readonly string[];
  readonly tagCount: number | null;
  readonly lang: string | null;
  readonly hanDictionaryStatus: HanDictionaryStatus | null;
}

const hanLanguage: Record<HanRegion, string> = { cn: 'zh-Hans-CN', tw: 'zh-Hant-TW', hk: 'zh-Hant-HK', jp: 'ja-JP', kr: 'ko-KR' };

export function catalogName(catalog: Readonly<Record<string, string>>, id: string): string {
  return catalog[id] ?? id;
}

export function operationOptions(model: AppModel): OperationOptions {
  const prefs = model.preferences;
  const character = INTERLEAVE_CHARACTERS.find(value => value.id === prefs.interleaveCharacter);
  const overlay = COMBINING_EFFECTS.find(value => value.id === prefs.selectedOverlay);
  return {
    interleaveSeparator: character?.value === null ? prefs.interleaveCustom : character?.value ?? ' ',
    interleavePosition: prefs.interleavePosition,
    zalgoCount: prefs.zalgoCount,
    zalgoPlacement: prefs.zalgoPlacement,
    zalgoSkipWhitespace: prefs.zalgoSkipWhitespace,
    zalgoSeed: model.zalgoSeed,
    overlayMarks: overlay?.marks ?? String.fromCodePoint(0x305),
    dakutenCategories: new Set(prefs.dakutenCategories),
    hanFrom: prefs.hanFrom,
    hanTo: prefs.hanTo,
    hanRegionalTerms: prefs.hanRegionalTerms,
  };
}

export function computeResult(model: AppModel, locale: LocaleId): Result {
  const ui = messages(locale).ui;
  const target = model.target();
  const base = { scope: target.kind, error: null, issues: [] as readonly string[], tagCount: null, lang: null, hanDictionaryStatus: null };
  if (model.activeSection === 'styles') {
    const id = model.preferences.selectedStyle;
    return { ...base, output: transformTextStyle(target.text, id), operation: messages(locale).styles[id] ?? ui.styleFallback };
  }
  if (model.activeSection === 'escapes') {
    if (model.escapeOperation === 'encode') {
      return { ...base, output: encodeEscapes(target.text, model.preferences.escapeFormat), operation: ui.encode };
    }
    const decoded = decodeEscapes(target.text, model.preferences.escapeMode);
    return { ...base, output: decoded.output, operation: ui.decode, issues: decoded.issues.map(issue => escapeIssueMessage(locale, issue)) };
  }
  const id = model.selectedTransformation;
  const operation = messages(locale).transformations[id]?.title ?? ui.transformationFallback;
  if (id === 'hanConvert') {
    const hanDictionaryStatus = model.hanDictionaryStatus;
    if (hanDictionaryStatus) return { ...base, operation, output: '', hanDictionaryStatus };
  }
  try {
    const output = applyTransformation(target.text, id, operationOptions(model));
    return {
      ...base, output, operation,
      tagCount: id === 'tag' ? tagScalarCount(output) : null,
      lang: id === 'hanConvert' ? hanLanguage[model.preferences.hanTo] : null,
    };
  } catch (error) {
    const message = error instanceof ConversionError ? conversionErrorMessage(locale, error) : ui.transformationFailed;
    return { ...base, output: target.text, operation, error: message };
  }
}

const PREVIEW_UNITS = 240;

/**
 * Catalog rows only show a line or two, so previews transform a bounded slice of the target. Backwards
 * styles start with the end of the text, so they read from the tail. Splits never land inside a
 * surrogate pair; a split grapheme cluster can only affect the hidden, overflowing end of the row.
 */
export class StylePreviews {
  private source: string | null = null;
  private readonly headCache = new Map<TextStyleId, string>();
  private readonly tailCache = new Map<TextStyleId, string>();
  private head = '';
  private tail = '';

  setSource(text: string): boolean {
    if (text === this.source) return false;
    const first = this.source === null;
    this.source = text;
    let head = text;
    let tail = text;
    if (text.length > PREVIEW_UNITS) {
      let end = PREVIEW_UNITS;
      if (isHighSurrogate(text.charCodeAt(end - 1))) end -= 1;
      let start = text.length - PREVIEW_UNITS;
      if (isLowSurrogate(text.charCodeAt(start))) start += 1;
      head = text.slice(0, end);
      tail = text.slice(start);
    }
    const headChanged = head !== this.head;
    const tailChanged = tail !== this.tail;
    if (headChanged) {
      this.head = head;
      this.headCache.clear();
    }
    if (tailChanged) {
      this.tail = tail;
      this.tailCache.clear();
    }
    return first || headChanged || tailChanged;
  }

  get(id: TextStyleId): string {
    const backwards = id.endsWith('Backwards');
    const cache = backwards ? this.tailCache : this.headCache;
    const cached = cache.get(id);
    if (cached !== undefined) return cached;
    const value = transformTextStyle(backwards ? this.tail : this.head, id);
    cache.set(id, value);
    return value;
  }
}

function isHighSurrogate(unit: number): boolean { return unit >= 0xd800 && unit <= 0xdbff; }
function isLowSurrogate(unit: number): boolean { return unit >= 0xdc00 && unit <= 0xdfff; }
