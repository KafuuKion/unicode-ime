import { decodeBraille, encodeBraille } from './braille.js';
import { decodeEscapes, encodeEscapes, type EscapeFormat, type EscapeMode, type EscapeResult } from './escapes.js';
import { decodeIDN, encodeIDN } from './idn.js';
import { ConversionError, decodePercent, encodePercent } from './percent.js';
import { decodeJSONString, encodeJSONString } from './jsonString.js';
import { convertTextBytes, type ByteOptions } from './textEncoding.js';
import { fromTagCharacters, toTagCharacters } from './tag.js';

export const CODECS = ['unicode', 'text', 'json', 'base64', 'idn', 'braille', 'tag', 'percent', 'emoji'] as const;
export type CodecId = typeof CODECS[number];
export type Direction = 'encode' | 'decode' | 'convert';
export interface CodecOptions extends ByteOptions {
  jsonQuoted: boolean;
  escapeFormat: EscapeFormat;
  escapeMode: EscapeMode;
  base64URLSafe: boolean;
  emojiCarrier: string;
  badApple: boolean;
}

const utf8 = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function decodeText(bytes: Uint8Array): string {
  try { return decoder.decode(bytes); }
  catch { throw new ConversionError('invalidUTF8'); }
}

export function encodeBase64(input: string, urlSafe = false): string {
  const bytes = utf8.encode(input);
  let binary = '';
  // Bound the argument count even when converting imported files.
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  const encoded = btoa(binary);
  return urlSafe ? encoded.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') : encoded;
}

export function decodeBase64(input: string): string {
  const text = input.replace(/[ \t\r\n]/g, '');
  if (/[-_]/.test(text) && /[+/]/.test(text)) throw new ConversionError('invalidBase64');
  const normalized = text.replaceAll('-', '+').replaceAll('_', '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized) || normalized.length % 4 === 1
    || (normalized.endsWith('=') && normalized.length % 4 !== 0)) {
    throw new ConversionError('invalidBase64');
  }
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  // atob ignores nonzero padding bits. Reject those in both alphabets.
  if (btoa(binary) !== padded) throw new ConversionError('invalidBase64');
  return decodeText(Uint8Array.from(binary, c => c.charCodeAt(0)));
}

const tagFlag = /^\u{1F3F4}\u{E0067}\u{E0062}(?:\u{E0065}\u{E006E}\u{E0067}|\u{E0073}\u{E0063}\u{E0074}|\u{E0077}\u{E006C}\u{E0073})\u{E007F}$/u;
const component = /^(?![#*0-9\p{Regional_Indicator}\p{Emoji_Modifier}])(?:\p{Emoji}\uFE0F?|\p{Emoji_Modifier_Base}\uFE0F?\p{Emoji_Modifier})$/u;

export function isEmojiCarrier(value: string): boolean {
  return /^[#*0-9]\uFE0F?\u20E3$/u.test(value) || /^\p{Regional_Indicator}{2}$/u.test(value)
    || tagFlag.test(value) || value.split('\u200D').every(part => component.test(part));
}

// Paul Butler indexes the 240 supplementary selectors from byte 16. Bad Apple's
// build.py instead stores each such byte verbatim in the low eight bits.
export function encodeEmoji(input: string, carrier: string, badApple = false): string {
  if (!input) return '';
  if (!isEmojiCarrier(carrier)) throw new ConversionError('invalidEmoji');
  const bytes = utf8.encode(input);
  let output = carrier;
  // A leading 0x0F must be distinguishable from the carrier's presentation selector.
  if (bytes[0] === 15 && !carrier.endsWith('\uFE0F')) output += '\uFE0F';
  const offset = badApple ? 0xe0100 : 0xe0100 - 16;
  for (const byte of bytes) output += String.fromCodePoint((byte < 16 ? 0xfe00 : offset) + byte);
  return output;
}

export function decodeEmoji(input: string, badApple = false): string {
  if (!input) return '';
  // Locate the final selector run without segmenting it as one enormous grapheme.
  let start = input.length;
  while (start > 0) {
    const unit = input.charCodeAt(start - 1);
    if (unit >= 0xfe00 && unit <= 0xfe0f) start--;
    else if (unit >= 0xdd00 && unit <= 0xddff && input.charCodeAt(start - 2) === 0xdb40) start -= 2;
    else break;
  }
  const carrier = input.slice(0, start);
  if (!isEmojiCarrier(carrier)) throw new ConversionError('invalidEmoji');
  if (input[start] === '\uFE0F') {
    if (input[start + 1] !== '\uFE0F' && !isEmojiCarrier(carrier + '\uFE0F')) throw new ConversionError('invalidEmojiPayload');
    start++;
  }
  if (start === input.length) throw new ConversionError('invalidEmojiPayload');

  const bytes = new Uint8Array(input.length - start);
  let count = 0;
  const offset = badApple ? 0xe0100 : 0xe0100 - 16;
  for (const scalar of input.slice(start)) {
    const point = scalar.codePointAt(0)!;
    if (point < 0xe0100) bytes[count++] = point - 0xfe00;
    else if (point >= offset + 16 && point <= offset + 255) bytes[count++] = point - offset;
    else throw new ConversionError('invalidEmojiPayload');
  }
  return decodeText(bytes.subarray(0, count));
}

export function applyCodec(input: string, id: CodecId, direction: Direction, options: CodecOptions): EscapeResult {
  if (!input) return { output: '', issues: [] };
  const encode = direction === 'encode';
  let output: string;
  switch (id) {
    case 'unicode':
      if (!encode) return decodeEscapes(input, options.escapeMode);
      output = encodeEscapes(input, options.escapeFormat);
      break;
    case 'text': output = convertTextBytes(input, direction, options); break;
    case 'json': output = encode ? encodeJSONString(input, options.jsonQuoted) : decodeJSONString(input); break;
    case 'base64': output = encode ? encodeBase64(input, options.base64URLSafe) : decodeBase64(input); break;
    case 'idn': output = encode ? encodeIDN(input) : decodeIDN(input); break;
    case 'braille': output = encode ? encodeBraille(input) : decodeBraille(input); break;
    case 'tag': output = encode ? toTagCharacters(input) : fromTagCharacters(input); break;
    case 'percent': output = encode ? encodePercent(input) : decodePercent(input); break;
    case 'emoji': output = encode ? encodeEmoji(input, options.emojiCarrier, options.badApple) : decodeEmoji(input, options.badApple); break;
  }
  return { output, issues: [] };
}
