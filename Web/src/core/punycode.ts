import { ConversionError } from './percent.js';

const BASE = 36;
const TMIN = 1;
const TMAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_CODE_POINT = 128;

const invalid = (reason: string): ConversionError => new ConversionError(`Invalid domain name: ${reason}`);
const threshold = (position: number, bias: number): number => position <= bias ? TMIN : position >= bias + TMAX ? TMAX : position - bias;
function adapt(delta: number, pointCount: number, first: boolean): number {
  let adjusted = first ? Math.floor(delta / DAMP) : Math.floor(delta / 2);
  adjusted += Math.floor(adjusted / pointCount);
  let position = 0;
  const limit = Math.floor(((BASE - TMIN) * TMAX) / 2);
  while (adjusted > limit) { adjusted = Math.floor(adjusted / (BASE - TMIN)); position += BASE; }
  return position + Math.floor(((BASE - TMIN + 1) * adjusted) / (adjusted + SKEW));
}
function encodedDigit(digit: number): string {
  if (digit >= 0 && digit < 26) return String.fromCharCode(0x61 + digit);
  if (digit < 36) return String.fromCharCode(0x30 + digit - 26);
  throw invalid('Punycode contains an invalid digit.');
}
function decodedDigit(character: string): number {
  const value = character.codePointAt(0) ?? -1;
  if (value >= 0x30 && value <= 0x39) return value - 0x30 + 26;
  if (value >= 0x41 && value <= 0x5a) return value - 0x41;
  if (value >= 0x61 && value <= 0x7a) return value - 0x61;
  throw invalid('Punycode contains an invalid digit.');
}
function checked(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw invalid('Punycode arithmetic overflow.');
  return value;
}

export function encodePunycode(input: string): string {
  const points = Array.from(input, value => value.codePointAt(0) ?? 0);
  let output = points.filter(value => value < 0x80).map(value => String.fromCodePoint(value)).join('');
  const basicCount = Array.from(output).length;
  let handled = basicCount;
  if (basicCount > 0) output += '-';
  let codePoint = INITIAL_CODE_POINT;
  let delta = 0;
  let bias = INITIAL_BIAS;
  while (handled < points.length) {
    const candidates = points.filter(value => value >= codePoint);
    if (candidates.length === 0) throw invalid('Punycode input cannot be encoded.');
    const next = Math.min(...candidates);
    delta = checked(delta + checked((next - codePoint) * (handled + 1)));
    codePoint = next;
    for (const value of points) {
      if (value < codePoint) delta = checked(delta + 1);
      if (value !== codePoint) continue;
      let quotient = delta;
      for (let weight = BASE; ; weight += BASE) {
        const limit = threshold(weight, bias);
        if (quotient < limit) break;
        output += encodedDigit(limit + ((quotient - limit) % (BASE - limit)));
        quotient = Math.floor((quotient - limit) / (BASE - limit));
      }
      output += encodedDigit(quotient);
      bias = adapt(delta, handled + 1, handled === basicCount);
      delta = 0;
      handled += 1;
    }
    delta = checked(delta + 1);
    codePoint = checked(codePoint + 1);
  }
  return output;
}

export function decodePunycode(input: string): string {
  const encoded = Array.from(input);
  const output: number[] = [];
  let inputIndex = 0;
  const delimiter = encoded.lastIndexOf('-');
  if (delimiter >= 0) {
    for (const character of encoded.slice(0, delimiter)) {
      const value = character.codePointAt(0) ?? 0x80;
      if (value >= 0x80) throw invalid('Punycode basic segment contains non-ASCII text.');
      output.push(value);
    }
    inputIndex = delimiter + 1;
  }
  let codePoint = INITIAL_CODE_POINT;
  let insertionIndex = 0;
  let bias = INITIAL_BIAS;
  while (inputIndex < encoded.length) {
    const previous = insertionIndex;
    let weight = 1;
    for (let position = BASE; ; position += BASE) {
      const character = encoded[inputIndex];
      if (character === undefined) throw invalid('Punycode input ends in an incomplete sequence.');
      inputIndex += 1;
      const digit = decodedDigit(character);
      insertionIndex = checked(insertionIndex + checked(digit * weight));
      const limit = threshold(position, bias);
      if (digit < limit) break;
      weight = checked(weight * (BASE - limit));
    }
    const pointCount = output.length + 1;
    bias = adapt(insertionIndex - previous, pointCount, previous === 0);
    codePoint = checked(codePoint + Math.floor(insertionIndex / pointCount));
    if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) throw invalid('Punycode decodes to an invalid Unicode scalar.');
    insertionIndex %= pointCount;
    output.splice(insertionIndex, 0, codePoint);
    insertionIndex += 1;
  }
  return String.fromCodePoint(...output);
}
