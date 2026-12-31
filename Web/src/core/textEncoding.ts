import { ConversionError } from './percent.js';

export const CHARSETS = ['UTF-8', 'UTF-16LE', 'UTF-16BE', 'GBK', 'GB18030', 'Big5', 'Shift_JIS', 'EUC-KR', 'ISO-8859-1', 'ASCII'] as const;
export const BYTE_FORMATS = ['hex', 'binary'] as const;
export type TextCharset = typeof CHARSETS[number];
export type ByteFormat = typeof BYTE_FORMATS[number];

export interface ByteOptions {
  charset: TextCharset;
  byteFormat: ByteFormat;
  sourceFormat: ByteFormat;
  targetFormat: ByteFormat;
  transcode: boolean;
  sourceCharset: TextCharset;
  targetCharset: TextCharset;
}

const digits = {
  hex: Array.from({ length: 256 }, (_, i) => i.toString(16).toUpperCase().padStart(2, '0')),
  binary: Array.from({ length: 256 }, (_, i) => i.toString(2).padStart(8, '0')),
};

export function formatBytes(bytes: Uint8Array, format: ByteFormat): string {
  const values = digits[format];
  let output = '';
  // Keep the temporary string array bounded for imported text.
  for (let i = 0; i < bytes.length; i += 4096) {
    if (i) output += ' ';
    output += Array.from(bytes.subarray(i, i + 4096), byte => values[byte]).join(' ');
  }
  return output;
}

export function parseBytes(input: string, format: ByteFormat): Uint8Array {
  const hex = format === 'hex';
  const width = hex ? 2 : 8;
  const radix = hex ? 16 : 2;
  const invalid = (): never => { throw new ConversionError(hex ? 'invalidHex' : 'invalidBinary'); };
  const bytes = new Uint8Array(Math.floor(input.length / width));
  let count = 0;
  let comma = false;
  for (let i = 0; i < input.length;) {
    const first = input[i];
    if (first === ' ' || first === '\n' || first === '\t' || first === '\r') { i++; continue; }
    if (first === ',') {
      if (!count || comma) invalid();
      comma = true;
      i++;
      continue;
    }
    comma = false;
    const prefix = input[i + 1]?.toLowerCase();
    if (hex ? (first === '0' || first === '\\') && prefix === 'x' : first === '0' && prefix === 'b') i += 2;
    const group = input.slice(i, i + width);
    if (!(hex ? /^[0-9a-f]{2}$/i : /^[01]{8}$/).test(group)) invalid();
    bytes[count++] = Number.parseInt(group, radix);
    i += width;
  }
  if (comma || (!count && input)) invalid();
  return bytes.subarray(0, count);
}

type Legacy = Exclude<TextCharset, 'UTF-8'|'UTF-16LE'|'UTF-16BE'|'ASCII'|'ISO-8859-1'>;
const encoder = new TextEncoder();
const strict = { fatal: true, ignoreBOM: true };
const unrepresentable = (charset: TextCharset): never => { throw new ConversionError('unrepresentableText', charset); };
const invalidBytes = (charset: TextCharset): never => { throw new ConversionError('invalidBytes', charset); };

function isPair(encoding: Legacy, lead: number, trail: number): boolean {
  if (lead < 0x81 || lead > 0xfe) return false;
  switch (encoding) {
    case 'Big5': return (trail >= 0x40 && trail <= 0x7e) || (trail >= 0xa1 && trail <= 0xfe);
    case 'EUC-KR': return (trail >= 0x41 && trail <= 0x5a) || (trail >= 0x61 && trail <= 0x7a) || (trail >= 0x81 && trail <= 0xfe);
    case 'Shift_JIS': return (lead <= 0x9f || (lead >= 0xe0 && lead <= 0xfc)) && trail >= 0x40 && trail !== 0x7f && trail <= 0xfc;
    default: return trail >= 0x40 && trail !== 0x7f && trail <= 0xfe;
  }
}

// TextEncoder supports only UTF-8. Invert the browser's local decoder on first
// use of each legacy encoding. Never treat replacement characters as mappings.
const reverseMaps = new Map<Legacy, Map<string, number>>();
// WHATWG's Big5 encoder uses the last mapping for these duplicate characters.
const lastBig5 = new Set('═╞╡╪十卅');

// Some ICU implementations expose KS X 1001 without the Windows Hangul
// extension under the EUC-KR label. Fill its 8,822 gaps in syllable order.
let extraHangul: Map<number, string> | undefined;
function fillHangul(pairs: Map<string, number>): void {
  extraHangul = new Map();
  let point = 0xac00;
  for (let lead = 0x81; lead <= 0xc6; lead++) {
    const end = lead < 0xa1 ? 0xfe : lead < 0xc6 ? 0xa0 : 0x52;
    for (let trail = 0x41; trail <= end; trail++) {
      if (!isPair('EUC-KR', lead, trail)) continue;
      while (pairs.has(String.fromCharCode(point))) point++;
      const syllable = String.fromCharCode(point++);
      const pair = lead * 256 + trail;
      pairs.set(syllable, pair);
      extraHangul.set(pair, syllable);
    }
  }
}
function reversePairs(charset: Legacy): Map<string, number> {
  const cached = reverseMaps.get(charset);
  if (cached) return cached;
  const decoder = new TextDecoder(charset);
  const pairs = new Map<string, number>();
  const partialKorean = charset === 'EUC-KR' && decoder.decode(Uint8Array.of(0x81, 0x41)) !== '갂';
  const bytes = new Uint8Array(2);
  for (let lead = 0x81; lead <= 0xfe; lead++) {
    bytes[0] = lead;
    for (let trail = 0x40; trail <= 0xfe; trail++) {
      if (!isPair(charset, lead, trail) || (partialKorean && (lead < 0xa1 || trail < 0xa1))) continue;
      bytes[1] = trail;
      const value = decoder.decode(bytes);
      if (!value || value.includes('\uFFFD') || (value.length > 1 && value.codePointAt(0)! <= 0xffff)) continue;
      if (!pairs.has(value) || (charset === 'Big5' && lastBig5.has(value))) pairs.set(value, lead * 256 + trail);
    }
  }
  if (partialKorean) fillHangul(pairs);
  reverseMaps.set(charset, pairs);
  return pairs;
}

// The GB18030 supplementary range is contiguous from pointer 189000.
// https://encoding.spec.whatwg.org/#index-gb18030-ranges-code-point
function writePointer(bytes: Uint8Array, i: number, pointer: number): void {
  bytes[i] = 0x81 + Math.floor(pointer / 12600);
  bytes[i + 1] = 0x30 + Math.floor(pointer / 1260) % 10;
  bytes[i + 2] = 0x81 + Math.floor(pointer / 10) % 126;
  bytes[i + 3] = 0x30 + pointer % 10;
}

let bmpPointers: Map<string, number> | undefined;
function gb18030Pointer(scalar: string, point: number): number | undefined {
  if (point >= 0x10000) return 189000 + point - 0x10000;
  if (!bmpPointers) {
    const bytes = new Uint8Array(39420 * 4);
    for (let i = 0; i < 39420; i++) writePointer(bytes, i * 4, i);
    const text = new TextDecoder('gb18030', strict).decode(bytes);
    bmpPointers = new Map();
    for (let i = 0; i < text.length; i++) bmpPointers.set(text.charAt(i), i);
  }
  return bmpPointers.get(scalar);
}

function encodeLegacy(text: string, charset: Legacy): Uint8Array {
  const bytes = new Uint8Array(text.length * (charset === 'GB18030' ? 4 : 2));
  let count = 0;
  for (const scalar of text) {
    const point = scalar.codePointAt(0)!;
    if (point < 128) bytes[count++] = point;
    else if (charset === 'GBK' && point === 0x20ac) bytes[count++] = 0x80;
    else if (charset === 'Shift_JIS' && point >= 0xff61 && point <= 0xff9f) bytes[count++] = point - 0xff61 + 0xa1;
    else {
      const pair = reversePairs(charset).get(scalar);
      if (pair !== undefined) {
        bytes[count++] = pair >> 8;
        bytes[count++] = pair & 255;
      } else {
        const pointer = charset === 'GB18030' ? gb18030Pointer(scalar, point) : undefined;
        if (pointer === undefined) return unrepresentable(charset);
        writePointer(bytes, count, pointer);
        count += 4;
      }
    }
  }
  return bytes.subarray(0, count);
}

export function encodeText(text: string, charset: TextCharset): Uint8Array {
  if (/\p{Surrogate}/u.test(text)) return unrepresentable(charset);
  switch (charset) {
    case 'UTF-8': return encoder.encode(text);
    case 'UTF-16LE': case 'UTF-16BE': {
      const bytes = new Uint8Array(text.length * 2);
      const view = new DataView(bytes.buffer);
      for (let i = 0; i < text.length; i++) view.setUint16(i * 2, text.charCodeAt(i), charset === 'UTF-16LE');
      return bytes;
    }
    case 'ASCII': case 'ISO-8859-1': {
      const limit = charset === 'ASCII' ? 127 : 255;
      const bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if (code > limit) return unrepresentable(charset);
        bytes[i] = code;
      }
      return bytes;
    }
    default: return encodeLegacy(text, charset);
  }
}

function validateLegacy(bytes: Uint8Array, charset: Legacy): void {
  // Browser decoders may accept extensions, e.g. GB18030 sequences as GBK.
  for (let i = 0; i < bytes.length;) {
    const lead = bytes[i++]!;
    if (lead < 128 || (charset === 'GBK' && lead === 0x80)
      || (charset === 'Shift_JIS' && lead >= 0xa1 && lead <= 0xdf)) continue;
    const trail = bytes[i++]!;
    if (isPair(charset, lead, trail)) continue;
    if (charset === 'GB18030' && lead >= 0x81 && lead <= 0xfe && trail >= 0x30 && trail <= 0x39) {
      const third = bytes[i++]!, fourth = bytes[i++]!;
      if (third >= 0x81 && third <= 0xfe && fourth >= 0x30 && fourth <= 0x39) continue;
    }
    invalidBytes(charset);
  }
}

/** Map one byte to one code unit, bounding the argument count for imported files. */
export function bytesToBinaryString(bytes: Uint8Array): string {
  const chunkSize = 8192;
  let text = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    text += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return text;
}

export function decodeTextBytes(bytes: Uint8Array, charset: TextCharset): string {
  // Browser labels for both of these are aliases of Windows-1252.
  if (charset === 'ASCII' || charset === 'ISO-8859-1') {
    if (charset === 'ASCII' && bytes.some(byte => byte > 127)) return invalidBytes(charset);
    return bytesToBinaryString(bytes);
  }
  if (charset !== 'UTF-8' && charset !== 'UTF-16LE' && charset !== 'UTF-16BE') validateLegacy(bytes, charset);
  try {
    const decoder = new TextDecoder(charset, strict);
    if (charset === 'EUC-KR') {
      reversePairs('EUC-KR');
      if (extraHangul) {
        let start = 0, output = '';
        for (let i = 0; i < bytes.length; i++) {
          const lead = bytes[i]!;
          if (lead < 128) continue;
          const trail = bytes[++i]!;
          if (lead >= 0xa1 && trail >= 0xa1) continue;
          const syllable = extraHangul.get(lead * 256 + trail);
          if (!syllable) return invalidBytes(charset);
          output += decoder.decode(bytes.subarray(start, i - 1)) + syllable;
          start = i + 1;
        }
        return output + decoder.decode(bytes.subarray(start));
      }
    }
    const decoded = decoder.decode(bytes);
    // Some ICU versions remap three ASCII controls in Shift_JIS.
    if (charset === 'Shift_JIS' && /[\x1a\x1c\x7f]/.test(decoded)) {
      const controls = new TextDecoder(charset).decode(Uint8Array.of(0x1a, 0x1c, 0x7f));
      if (controls === '\x1c\x7f\x1a') return decoded.replace(/[\x1a\x1c\x7f]/g, c => c === '\x1c' ? '\x1a' : c === '\x7f' ? '\x1c' : '\x7f');
    }
    return decoded;
  } catch { return invalidBytes(charset); }
}

export function convertTextBytes(input: string, direction: 'encode'|'decode'|'convert', options: ByteOptions): string {
  if (direction === 'encode') return formatBytes(encodeText(input, options.charset), options.byteFormat);
  if (direction === 'decode') return decodeTextBytes(parseBytes(input, options.byteFormat), options.charset);
  const bytes = parseBytes(input, options.sourceFormat);
  const output = options.transcode ? encodeText(decodeTextBytes(bytes, options.sourceCharset), options.targetCharset) : bytes;
  return formatBytes(output, options.targetFormat);
}
