import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeEscapes, encodeEscapes } from '../src/core/escapes.js';
import { decodeIDN, encodeIDN } from '../src/core/idn.js';
import { decodePercent, encodePercent } from '../src/core/percent.js';
import { decodePunycode, encodePunycode } from '../src/core/punycode.js';

test('percent conversion preserves ASCII and strictly decodes UTF-8 runs',()=>{
  assert.equal(encodePercent('ASCII % + é你😀'),'ASCII % + %C3%A9%E4%BD%A0%F0%9F%98%80');
  assert.equal(decodePercent('left=%41, word=%c3%a9, han=%E4%BD%A0'),'left=A, word=é, han=你');
  assert.equal(decodePercent('%EF%BB%BF%41/%EF%BB%BF'), '\uFEFFA/\uFEFF');
  assert.equal(decodePercent(encodePercent('\uFEFF A\uFEFF B')), '\uFEFF A\uFEFF B');
  assert.throws(() => decodePercent('%A😀'), /Invalid percent escape: %A😀/);
  assert.throws(()=>decodePercent('%G0'),/Invalid percent escape/);
  assert.throws(()=>decodePercent('%C3%28'),/valid UTF-8/);
});

test('malformed fixed-width escapes preserve whole supplementary scalars in issue details', () => {
  const input = '\\uABC😀 \\u1😀BC \\u0041';
  assert.deepEqual(decodeEscapes(input, 'common'), {
    output: '\\uABC😀 \\u1😀BC A',
    issues: [
      {code: 'invalidUnicodeEscape', detail: '\\uABC😀'},
      {code: 'invalidUnicodeEscape', detail: '\\u1😀BC'},
    ],
  });
});

test('Punycode supports long inputs without relying on JavaScript argument limits', () => {
  const input = 'é'.repeat(150_000);
  assert.equal(decodePunycode(encodePunycode(input)), input);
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

test('invalid escape candidates recover at the next supported candidate',()=>{
  // Keep these vectors identical to UnicodeEscapeConverterTests.swift.
  const cases = [
    {input:'\\u{Z \\u{41}',output:'\\u{Z A',issue:'\\u{'},
    {input:'&#Z &#65;',output:'&#Z A',issue:'&#'},
    {input:'\\uZZ\\u0041',output:'\\uZZA',issue:'\\uZZ'},
    {input:'\\u12\\u0041',output:'\\u12A',issue:'\\u12'},
    {input:'\\u{41 U+0042',output:'\\u{41 B',issue:'\\u{41'},
    {input:'&#12\\u0041',output:'&#12A',issue:'&#12'},
    {input:'\\u{ZZ}',output:'\\u{ZZ}',issue:'\\u{ZZ}'},
    {input:'&#xZZ;',output:'&#xZZ;',issue:'&#xZZ;'},
  ];
  for (const entry of cases) {
    const result = decodeEscapes(entry.input,'broad');
    assert.equal(result.output,entry.output);
    assert.deepEqual(result.issues,[{code:'invalidUnicodeEscape',detail:entry.issue}]);
  }
  assert.deepEqual(decodeEscapes('\\u{ZZ U+0041}','common'),{
    output:'\\u{ZZ U+0041}',issues:[{code:'invalidUnicodeEscape',detail:'\\u{ZZ U+0041}'}],
  });
});

test('many unterminated candidates preserve fragments and decode the valid suffix',()=>{
  for (const prefix of ['\\u{Z','&#Z']) {
    const result = decodeEscapes(prefix.repeat(4096) + '\\u0041','broad');
    assert.equal(result.output,prefix.repeat(4096) + 'A');
    assert.equal(result.issues.length,4096);
  }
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

test('IDN numeric labels preserve domain spelling and match native vectors',()=>{
  // Keep these vectors identical to IDNConverterTests.swift.
  const cases = [
    {input:'1234',ascii:'1234',unicode:'1234'},
    {input:'example.123',ascii:'example.123',unicode:'example.123'},
    {input:'1.2.3',ascii:'1.2.3',unicode:'1.2.3'},
    {input:'001.002.003.004',ascii:'001.002.003.004',unicode:'001.002.003.004'},
    {input:'1.2.3.0x4',ascii:'1.2.3.0x4',unicode:'1.2.3.0x4'},
    {input:'EXAMPLE.0X4.',ascii:'example.0x4.',unicode:'example.0x4.'},
    {input:'bücher.123',ascii:'xn--bcher-kva.123',unicode:'bücher.123'},
    {input:'１２３。ＥＸＡＭＰＬＥ．',ascii:'123.example.',unicode:'123.example.'},
  ];
  for (const entry of cases) {
    assert.equal(encodeIDN(entry.input),entry.ascii);
    assert.equal(decodeIDN(entry.ascii),entry.unicode);
  }
});

test('IDN validation preserves mapped-label, Bidi, DNS length, and root-dot checks',()=>{
  for (const input of ['a.\u00AD.com','\u00AD','1.مثال','a\u200Db.com','aא.com','example..com','example.com..']) {
    assert.throws(()=>encodeIDN(input),/Invalid domain name/);
    assert.throws(()=>decodeIDN(input),/Invalid domain name/);
  }
  const maximum = ['a'.repeat(63),'b'.repeat(63),'c'.repeat(63),'d'.repeat(61)].join('.');
  assert.equal(maximum.length,253);
  assert.equal(encodeIDN(maximum),maximum);
  assert.equal(decodeIDN(maximum + '.'),maximum + '.');
  const overlong = ['a'.repeat(63),'b'.repeat(63),'c'.repeat(63),'d'.repeat(62)].join('.');
  assert.throws(()=>encodeIDN(overlong),/Invalid domain name/);
  assert.throws(()=>decodeIDN(overlong),/Invalid domain name/);
});

test('IDN Bidi rules accept RTL digits and NSM tails and reject mixed directions',()=>{
  // Keep these vectors identical to IDNConverterTests.swift.
  const accepted = ['مثال.example','مثال1.example','مثال١.example','אב\u05B0.example','abc123.مثال','123.example'];
  for (const input of accepted) {
    const ascii = encodeIDN(input);
    assert.equal(encodeIDN(ascii),ascii);
    assert.equal(decodeIDN(ascii),input);
  }
  const rejected = ['abcא.example','אa.example','1א.example','123.مثال','مثال1١.example'];
  for (const input of rejected) {
    assert.throws(()=>encodeIDN(input),/Invalid domain name/);
    assert.throws(()=>decodeIDN(input),/Invalid domain name/);
    const ascii = input.split('.').map(label=>/[^\x00-\x7F]/.test(label)?'xn--'+encodePunycode(label):label).join('.');
    assert.throws(()=>encodeIDN(ascii),/Invalid domain name/);
    assert.throws(()=>decodeIDN(ascii),/Invalid domain name/);
  }
});
