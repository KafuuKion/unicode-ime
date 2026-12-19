import { ConversionError } from './percent.js';

export function encodeJSONString(input: string, quoted: boolean): string {
  if (/\p{Surrogate}/u.test(input)) throw new ConversionError('invalidJSON');
  const encoded = JSON.stringify(input);
  return quoted ? encoded : encoded.slice(1, -1);
}

export function decodeJSONString(input: string): string {
  // Only JSON whitespace is legal around a quoted literal. Keep every space in raw content.
  const literal = /^[ \r\n\t]*"/.test(input) ? input : '"' + input + '"';
  let decoded: unknown;
  try { decoded = JSON.parse(literal); }
  catch { throw new ConversionError('invalidJSON'); }
  if (typeof decoded !== 'string' || /\p{Surrogate}/u.test(decoded)) throw new ConversionError('invalidJSON');
  return decoded;
}
