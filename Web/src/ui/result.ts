// Pure result computation shared by the catalog previews, the results dock, and Full Result.
import { COMBINING_EFFECTS } from '../core/combining.js';
import { decodeEscapes, encodeEscapes } from '../core/escapes.js';
import { INTERLEAVE_CHARACTERS } from '../core/interleave.js';
import { applyTransformation, type OperationOptions } from '../core/operations.js';
import { ConversionError } from '../core/percent.js';
import { tagScalarCount, TEXT_STYLES, transformTextStyle, type TextStyleId } from '../core/textStyles.js';
import { conversionErrorMessage, escapeIssueMessage, messages, type LocaleId } from '../localization.js';
import type { AppModel } from '../state/model.js';

export interface Result {
  readonly output: string;
  /** Name of the operation that produced the output, e.g. "Sans Bold" or "Encode". */
  readonly operation: string;
  readonly scope: 'selection' | 'entireInput';
  readonly error: string | null;
  readonly issues: readonly string[];
  readonly tagCount: number | null;
}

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
  };
}

export function computeResult(model: AppModel, locale: LocaleId): Result {
  const ui = messages(locale).ui;
  const target = model.target();
  const base = { scope: target.kind, error: null, issues: [] as readonly string[], tagCount: null };
  if (model.activeSection === 'styles') {
    const id = model.preferences.selectedStyle;
    const output = transformTextStyle(target.text, id);
    const invisible = TEXT_STYLES.find(value => value.id === id)?.invisible === true;
    return { ...base, output, operation: messages(locale).styles[id] ?? ui.styleFallback, tagCount: invisible ? tagScalarCount(output) : null };
  }
  if (model.activeSection === 'escapes') {
    if (model.escapeOperation === 'encode') {
      return { ...base, output: encodeEscapes(target.text, model.preferences.escapeFormat), operation: ui.encode };
    }
    const decoded = decodeEscapes(target.text, model.preferences.escapeMode);
    return { ...base, output: decoded.output, operation: ui.decode, issues: decoded.issues.map(issue => escapeIssueMessage(locale, issue)) };
  }
  const operation = messages(locale).transformations[model.selectedTransformation]?.title ?? ui.transformationFallback;
  try {
    return { ...base, output: applyTransformation(target.text, model.selectedTransformation, operationOptions(model)), operation };
  } catch (error) {
    const message = error instanceof ConversionError ? conversionErrorMessage(locale, error) : ui.transformationFailed;
    return { ...base, output: target.text, operation, error: message };
  }
}

/** Printable ASCII is what the Tag style maps; everything else stays visible. */
export function invisibleScalarCount(input: string): number {
  let count = 0;
  for (const scalar of input) {
    const value = scalar.codePointAt(0) ?? 0;
    if (value >= 0x20 && value <= 0x7e) count += 1;
    else if (value >= 0xe0020 && value <= 0xe007e) count += 1;
  }
  return count;
}

const PREVIEW_UNITS = 240;

/**
 * Catalog rows only show a line or two, so previews transform a bounded slice of the target. Backwards
 * styles start with the end of the text, so they read from the tail. Splits never land inside a
 * surrogate pair; a split grapheme cluster can only affect the hidden, overflowing end of the row.
 */
export class StylePreviews {
  private source = '';
  private readonly cache = new Map<TextStyleId, string>();
  private head = '';
  private tail = '';
  private invisible = 0;

  get(text: string, id: TextStyleId): string {
    if (text !== this.source) this.reset(text);
    const cached = this.cache.get(id);
    if (cached !== undefined) return cached;
    const value = transformTextStyle(id.endsWith('Backwards') ? this.tail : this.head, id);
    this.cache.set(id, value);
    return value;
  }

  invisibleCount(text: string): number {
    if (text !== this.source) this.reset(text);
    return this.invisible;
  }

  private reset(text: string): void {
    this.source = text;
    this.cache.clear();
    this.invisible = invisibleScalarCount(text);
    if (text.length <= PREVIEW_UNITS) {
      this.head = text;
      this.tail = text;
      return;
    }
    let end = PREVIEW_UNITS;
    if (isHighSurrogate(text.charCodeAt(end - 1))) end -= 1;
    let start = text.length - PREVIEW_UNITS;
    if (isLowSurrogate(text.charCodeAt(start))) start += 1;
    this.head = text.slice(0, end);
    this.tail = text.slice(start);
  }
}

function isHighSurrogate(unit: number): boolean { return unit >= 0xd800 && unit <= 0xdbff; }
function isLowSurrogate(unit: number): boolean { return unit >= 0xdc00 && unit <= 0xdfff; }
