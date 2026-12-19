import test from 'node:test';
import assert from 'node:assert/strict';
import { convertTextBytes, decodeTextBytes, encodeText, formatBytes, parseBytes, type TextCharset } from '../src/core/textEncoding.js';
import { decodeJSONString, encodeJSONString } from '../src/core/jsonString.js';
import { AppModel } from '../src/state/model.js';
import { DEFAULT_PREFERENCES, normalizePreferences } from '../src/state/preferences.js';
import { computeResult } from '../src/ui/result.js';

test('Text encoding matches the byte strings used by the Swift host and keyboard', () => {
  const samples: [TextCharset, string, string][] = [
    ['UTF-8', 'A中😀', '41 E4 B8 AD F0 9F 98 80'],
    ['UTF-16LE', 'A中😀', '41 00 2D 4E 3D D8 00 DE'],
    ['UTF-16BE', 'A中😀', '00 41 4E 2D D8 3D DE 00'],
    ['GBK', '中文', 'D6 D0 CE C4'],
    ['GBK', '亐€亐', '81 80 80 81 80'],
    ['GB18030', '中€😀', 'D6 D0 A2 E3 94 39 FC 36'],
    ['GB18030', '\uFEFF😀', '84 31 95 33 94 39 FC 36'],
    ['Big5', '繁體十卅', 'C1 63 C5 E9 A4 51 A4 CA'],
    ['Shift_JIS', '日本語～', '93 FA 96 7B 8C EA 81 60'],
    ['EUC-KR', '한글똠', 'C7 D1 B1 DB 8C 63'],
    ['ISO-8859-1', '\u0080éÿ', '80 E9 FF'],
    ['ASCII', 'A\0~', '41 00 7E'],
  ];
  for (const [charset, text, hex] of samples) {
    const bytes = encodeText(text, charset);
    assert.equal(formatBytes(bytes, 'hex'), hex, charset);
    assert.equal(decodeTextBytes(parseBytes(hex, 'hex'), charset), text, charset);
    assert.equal(decodeTextBytes(parseBytes(formatBytes(bytes, 'binary'), 'binary'), charset), text, charset);
  }
});

test('Text encoding preserves scalar spelling, byte order, BOM and the Korean extension', () => {
  for (const charset of ['UTF-8', 'UTF-16LE', 'UTF-16BE', 'GB18030'] as const) {
    const text = '\uFEFF\uFEFFe\u0301\uFFFD\0\u{10FFFF}';
    assert.equal(decodeTextBytes(encodeText(text, charset), charset), text);
  }
  const hangul = Array.from({ length: 11172 }, (_, i) => String.fromCharCode(0xac00 + i)).join('');
  assert.equal(decodeTextBytes(encodeText(hangul, 'EUC-KR'), 'EUC-KR'), hangul);
  const controls = '\u001a\u001c\u007f';
  assert.equal(decodeTextBytes(encodeText(controls, 'Shift_JIS'), 'Shift_JIS'), controls);
});

test('Lossy conversions and malformed bytes report errors instead of inserting replacement characters', () => {
  for (const [charset, text] of [['GBK','😀'],['Big5','😀'],['Shift_JIS','〜'],['EUC-KR','😀'],['ASCII','é'],['ISO-8859-1','€'],['UTF-8','\uD800']] as const) {
    assert.throws(() => encodeText(text, charset), /cannot be encoded/);
  }
  for (const [charset, hex] of [
    ['UTF-8','FF'],['UTF-8','ED A0 80'],['UTF-16LE','41'],['UTF-16LE','00 D8'],['UTF-16BE','DC 00'],
    ['GBK','81'],['GBK','81 30 81 30'],['GBK','81 7F'],['GB18030','80'],['GB18030','FE 39 FE 39'],
    ['Big5','A4'],['Shift_JIS','82'],['EUC-KR','81'],['ASCII','80'],
  ] as const) {
    assert.throws(() => decodeTextBytes(parseBytes(hex, 'hex'), charset), /not valid/);
  }
});

test('Raw bytes accept prefixes and separators without requiring valid text', () => {
  const binary = '00000000 11111111 01000001 01000010 01000011';
  const prefs = DEFAULT_PREFERENCES;
  assert.equal(convertTextBytes('00,0xfF\\X41 0x420X43', 'convert', prefs), binary);
  assert.equal(convertTextBytes('0000000011111111,\n0B010000010b01000010\t01000011', 'convert',
    { ...prefs, sourceFormat:'binary', targetFormat:'hex' }), '00 FF 41 42 43');
  const allBytes = Uint8Array.from({ length: 12000 }, (_, i) => i % 256);
  for (const format of ['hex', 'binary'] as const) assert.deepEqual(parseBytes(formatBytes(allBytes, format), format), allBytes);
  for (const bad of [' ', ',', ',41', '41,', '41, ,42', 'A', '0x', '0x0x41', '4 1', 'A0x42', '41\\x4', 'G0', '４１']) {
    assert.throws(() => parseBytes(bad, 'hex'), /hexadecimal/);
  }
  for (const bad of [' \t', '0b', '0b0b01000001', '0100000', '0100 0001', '01000002', '0b010000010b01']) {
    assert.throws(() => parseBytes(bad, 'binary'), /binary/);
  }
});

test('Transcoding changes both character encoding and output notation without editing the draft', () => {
  const model = new AppModel();
  model.activeSection = 'escapes';
  model.selectedCodec = 'text';
  model.codecDirection = 'convert';
  model.replaceDraft('D6 D0', 'Edit');
  const prefs = model.preferences;
  assert.equal(computeResult(model, 'zh-Hans').output, '11010110 11010000');
  prefs.transcode = true;
  assert.ok(computeResult(model, 'zh-Hans').error?.includes('UTF-8'));
  prefs.sourceCharset = 'GBK';
  prefs.targetCharset = 'UTF-8';
  prefs.targetFormat = 'hex';
  assert.equal(computeResult(model, 'zh-Hans').output, 'E4 B8 AD');
  prefs.targetFormat = 'binary';
  prefs.targetCharset = 'UTF-16BE';
  assert.equal(computeResult(model, 'zh-Hans').output, '01001110 00101101');
  prefs.targetCharset = 'ASCII';
  assert.ok(computeResult(model, 'zh-Hans').error?.includes('ASCII'));
  assert.equal(model.draft, 'D6 D0');
});

test('JSON escapes round-trip quoted and raw content without changing significant whitespace', () => {
  const text = '  中😀 /"\\\b\f\n\r\t\0\u000b\u001f\u2028\u2029 ';
  const raw = '  中😀 /\\"\\\\\\b\\f\\n\\r\\t\\u0000\\u000b\\u001f\u2028\u2029 ';
  assert.equal(encodeJSONString(text, false), raw);
  assert.equal(encodeJSONString(text, true), '"' + raw + '"');
  assert.equal(decodeJSONString(raw), text);
  assert.equal(decodeJSONString('\t "' + raw + '"\r\n'), text);
  assert.equal(decodeJSONString('\\uFEFF\\u0065\\u0301\\uD83D\\uDE00\\/'), '\uFEFFe\u0301😀/');
  assert.equal(decodeJSONString('  false  '), '  false  ');
  assert.equal(decodeJSONString('""'), '');
});

test('JSON rejects bad escapes, unpaired surrogates, extra literals and control characters', () => {
  for (const invalid of ['\\x41','\\q','\\u00','\\uG001','\\uD800','\\uDC00','\\uD800\\u0061',
    '"a', 'a"b', '"a" "b"', '\u00a0"a"', 'a\tb', '"a\nb"', 'a\\']) {
    assert.throws(() => decodeJSONString(invalid), /Invalid JSON/);
  }
});

test('Codec preferences persist independently and ignore invalid charset and format values', () => {
  const prefs = normalizePreferences({ charset:'GBK', byteFormat:'binary', sourceFormat:'unknown',targetFormat:'hex',
    transcode:true,sourceCharset:'UTF-32',targetCharset:'Big5',jsonQuoted:false }, 'en');
  assert.deepEqual(prefs, { ...DEFAULT_PREFERENCES,charset:'GBK',byteFormat:'binary',targetFormat:'hex',
    transcode:true,targetCharset:'Big5',jsonQuoted:false });
});
