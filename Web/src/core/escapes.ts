import { scalarFrom, scalarHex } from './unicode.js';

export type EscapeFormat = 'utf16' | 'swift' | 'uPlus' | 'htmlHex' | 'htmlDecimal';
export type EscapeMode = 'common' | 'broad';
export type EscapeIssueCode = 'invalidUnicodeEscape';
export interface EscapeIssue { readonly code: EscapeIssueCode; readonly detail: string; }
export interface EscapeResult { readonly output: string; readonly issues: readonly EscapeIssue[]; }

export function encodeEscapes(input: string, format: EscapeFormat): string {
  return Array.from(input, scalar => {
    const value = scalar.codePointAt(0) ?? 0;
    switch (format) {
      case 'utf16': {
        if (value <= 0xffff) return `\\u${scalarHex(value, 4)}`;
        const supplementary = value - 0x10000;
        return `\\u${scalarHex(0xd800 + (supplementary >> 10), 4)}\\u${scalarHex(0xdc00 + (supplementary & 0x3ff), 4)}`;
      }
      case 'swift': return `\\u{${scalarHex(value)}}`;
      case 'uPlus': return `U+${scalarHex(value, 4)}`;
      case 'htmlHex': return `&#x${scalarHex(value)};`;
      case 'htmlDecimal': return `&#${value};`;
    }
  }).join('');
}

interface Parsed { readonly end: number; readonly scalar: string | null; }
const hex = (value: string): boolean => /^[0-9a-fA-F]+$/.test(value);

function isEscapeStart(input: string, start: number, mode: EscapeMode): boolean {
  return input.startsWith('\\u', start) || mode === 'broad' && (input.startsWith('U+', start) || input.startsWith('&#', start));
}

// Scan only the current candidate; unterminated issue fragments remain prefix + digits.
function parseDelimited(input: string, contentStart: number, terminator: string, radix: 10 | 16, mode: EscapeMode): Parsed {
  let index = contentStart;
  let digitEnd = contentStart;
  const digit = radix === 16 ? /[0-9a-fA-F]/ : /[0-9]/;
  while (index < input.length) {
    if (input[index] === terminator) {
      const content = input.slice(contentStart, index);
      const valid = content.length > 0 && (radix === 16 ? hex(content) : /^\d+$/.test(content));
      return { end: index + 1, scalar: valid ? scalarFrom(Number.parseInt(content, radix)) : null };
    }
    if (isEscapeStart(input, index, mode)) break;
    if (digitEnd === index && digit.test(input[index] ?? '')) digitEnd += 1;
    index += 1;
  }
  return { end: digitEnd, scalar: null };
}

function parseBackslash(input: string, start: number, mode: EscapeMode): Parsed {
  if (input[start + 2] === '{') {
    return parseDelimited(input, start + 3, '}', 16, mode);
  }
  let end = start + 2;
  for (let count = 0; count < 4 && end < input.length && !isEscapeStart(input, end, mode); count += 1) {
    end += input.codePointAt(end)! > 0xffff ? 2 : 1;
  }
  const content = input.slice(start + 2, end);
  if (end !== start + 6 || !hex(content)) return { end, scalar: null };
  const first = Number.parseInt(content, 16);
  if (first >= 0xd800 && first <= 0xdbff) {
    const secondStart = end;
    const secondEnd = secondStart + 6;
    const secondText = input.slice(secondStart, secondEnd);
    if (!/^\\u[0-9a-fA-F]{4}$/.test(secondText)) return { end, scalar: null };
    const second = Number.parseInt(secondText.slice(2), 16);
    if (second < 0xdc00 || second > 0xdfff) return { end, scalar: null };
    return { end: secondEnd, scalar: String.fromCodePoint(0x10000 + ((first - 0xd800) << 10) + second - 0xdc00) };
  }
  return { end, scalar: scalarFrom(first) };
}

function parseUPlus(input: string, start: number): Parsed {
  let end = start + 2;
  while (end < input.length && /[0-9a-fA-F]/.test(input[end] ?? '')) end += 1;
  const content = input.slice(start + 2, end);
  return { end, scalar: content.length >= 4 && content.length <= 6 ? scalarFrom(Number.parseInt(content, 16)) : null };
}

function parseHtml(input: string, start: number, mode: EscapeMode): Parsed {
  const isHex = /[xX]/.test(input[start + 2] ?? '');
  const contentStart = start + (isHex ? 3 : 2);
  return parseDelimited(input, contentStart, ';', isHex ? 16 : 10, mode);
}

export function decodeEscapes(input: string, mode: EscapeMode): EscapeResult {
  let output = '';
  const issues: EscapeIssue[] = [];
  for (let index = 0; index < input.length;) {
    let parsed: Parsed | null = null;
    if (input.startsWith('\\u', index)) parsed = parseBackslash(input, index, mode);
    else if (mode === 'broad' && input.startsWith('U+', index)) parsed = parseUPlus(input, index);
    else if (mode === 'broad' && input.startsWith('&#', index)) parsed = parseHtml(input, index, mode);
    if (!parsed) {
      const point = input.codePointAt(index) ?? 0;
      output += String.fromCodePoint(point);
      index += point > 0xffff ? 2 : 1;
      continue;
    }
    const fragment = input.slice(index, parsed.end);
    if (parsed.scalar === null) {
      output += fragment;
      issues.push({code:'invalidUnicodeEscape',detail:fragment});
    } else output += parsed.scalar;
    index = parsed.end;
  }
  return { output, issues };
}
