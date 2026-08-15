import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeEscapes, encodeEscapes } from '../src/core/escapes.js';
import { decodeIDN, encodeIDN } from '../src/core/idn.js';
import { decodePercent, encodePercent } from '../src/core/percent.js';
import { decodePunycode, encodePunycode } from '../src/core/punycode.js';

test('percent conversion preserves ASCII and strictly decodes UTF-8 runs',()=>{
  assert.equal(encodePercent('ASCII % + é你😀'),'ASCII % + %C3%A9%E4%BD%A0%F0%9F%98%80');
  assert.equal(decodePercent('left=%41, word=%c3%a9, han=%E4%BD%A0'),'left=A, word=é, han=你');
  assert.throws(()=>decodePercent('%G0'),/Invalid percent escape/);
  assert.throws(()=>decodePercent('%C3%28'),/valid UTF-8/);
});

test('all escape formats encode and common/broad modes decode',()=>{
  assert.equal(encodeEscapes('A你😀','utf16'),'\\u0041\\u4F60\\uD83D\\uDE00');
  assert.equal(encodeEscapes('A你😀','swift'),'\\u{41}\\u{4F60}\\u{1F600}');
  assert.equal(encodeEscapes('A你😀','uPlus'),'U+0041U+4F60U+1F600');
  assert.equal(encodeEscapes('A你😀','htmlHex'),'&#x41;&#x4F60;&#x1F600;');
  assert.equal(encodeEscapes('A你😀','htmlDecimal'),'&#65;&#20320;&#128512;');
  assert.equal(decodeEscapes('\\u4F60 \\uD83D\\uDE00 \\u{1F642}','common').output,'你 😀 🙂');
  assert.equal(decodeEscapes('U+4F60 &#x1f600; &#20320;','broad').output,'你 😀 你');
  const invalid=decodeEscapes('\\u12G4 \\uD83D U+12 &#xZZ;','broad');
  assert.equal(invalid.output,'\\u12G4 \\uD83D U+12 &#xZZ;');
  assert.equal(invalid.issues.length,4);
});

test('RFC 3492 Punycode and validated nontransitional IDN vectors match native',()=>{
  assert.equal(encodePunycode('bücher'),'bcher-kva');
  assert.equal(decodePunycode('bcher-kva'),'bücher');
  assert.equal(encodeIDN('bücher.example'),'xn--bcher-kva.example');
  assert.equal(encodeIDN('faß.de'),'xn--fa-hia.de');
  assert.equal(encodeIDN('例え.テスト'),'xn--r8jz45g.xn--zckzah');
  assert.equal(decodeIDN('xn--bcher-kva｡example.'),'bücher.example.');
  for(const invalid of ['https://example.com','example..com','xn--.com','ab--cd.com','under_score.com',`${'a'.repeat(64)}.com`]) assert.throws(()=>encodeIDN(invalid),/Invalid domain name/);
});
