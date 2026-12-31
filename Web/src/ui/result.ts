// Result computation shared by the catalog previews, the results dock, and Full Result.
import { COMBINING_EFFECTS } from '../core/combining.js';
import { applyCodec } from '../core/codecs.js';
import type { HanRegion } from '../core/han.js';
import { INTERLEAVE_CHARACTERS } from '../core/interleave.js';
import { applyTransformation, type OperationOptions } from '../core/operations.js';
import { ConversionError } from '../core/percent.js';
import { tagScalarCount } from '../core/tag.js';
import { transformTextStyle, type TextStyleId } from '../core/textStyles.js';
import { conversionErrorMessage, escapeIssueMessage, messages, type LocaleId } from '../localization.js';
import type { AppModel, HanDictionaryStatus } from '../state/model.js';

export interface Result {
  readonly layout?: { font: string; compact: boolean; banner: boolean };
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

function codecTitle(model: AppModel, text: ReturnType<typeof messages>): string {
  const { selectedCodec, codecDirection: direction, preferences: prefs } = model;
  const ui = text.ui;
  if (selectedCodec === 'text') {
    if (direction === 'convert') {
      const from = ui.byteFormats[prefs.sourceFormat];
      const to = ui.byteFormats[prefs.targetFormat];
      if (!prefs.transcode) return from + ' → ' + to;
      if (prefs.sourceFormat === prefs.targetFormat) return prefs.sourceCharset + ' → ' + prefs.targetCharset;
      const short = { hex: 'HEX', binary: 'BIN' };
      return prefs.sourceCharset + ' ' + short[prefs.sourceFormat] + ' → ' + prefs.targetCharset + ' ' + short[prefs.targetFormat];
    }
    return ui.codecOperation(prefs.charset + ' ' + ui.byteFormats[prefs.byteFormat], ui[direction]);
  }
  return ui.codecOperation(text.codecs[selectedCodec], ui[direction]);
}

export function computeResult(model: AppModel, locale: LocaleId): Result {
  const text = messages(locale);
  const ui = text.ui;
  const target = model.target();
  const base = { scope: target.kind, error: null, issues: [] as readonly string[], tagCount: null, lang: null, hanDictionaryStatus: null };
  if (model.restoring) return { ...base, output: model.restored(target.text), operation: ui.restoreText };
  if (model.activeSection === 'styles') {
    const id = model.preferences.selectedStyle;
    return { ...base, output: transformTextStyle(target.text, id), operation: text.styles[id] ?? ui.styleFallback };
  }
  const codec = model.activeSection === 'escapes' ? model.selectedCodec : null;
  const id = model.selectedTransformation;
  const operation = codec ? codecTitle(model, text)
    : text.transformations[id]?.title ?? ui.transformationFallback;
  try {
    if (codec) {
      const { output, issues } = applyCodec(target.text, codec, model.codecDirection, {
        ...model.preferences, emojiCarrier: model.emojiCarrier,
      });
      return {
        ...base, output, operation,
        issues: issues.map(issue => escapeIssueMessage(locale, issue)),
        tagCount: codec === 'tag' && model.codecDirection === 'encode' ? tagScalarCount(output) : null,
      };
    }
    if (id === 'hanConvert') {
      const hanDictionaryStatus = model.hanDictionaryStatus;
      if (hanDictionaryStatus) return { ...base, operation, output: '', hanDictionaryStatus };
    }
    return {
      ...base, output: applyTransformation(target.text, id, operationOptions(model)), operation,
      lang: id === 'hanConvert' ? hanLanguage[model.preferences.hanTo] : null,
    };
  } catch (error) {
    const message = error instanceof ConversionError ? conversionErrorMessage(locale, error) : ui.transformationFailed;
    return { ...base, output: target.text, operation, error: message };
  }
}

export const PREVIEW_UNITS = 240;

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
