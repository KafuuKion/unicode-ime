import assert from 'node:assert/strict';
import test from 'node:test';
import { banner, type BannerOptions } from '../src/typesetting/banner.js';

const defaults: BannerOptions = { style:'solid', ink:'', gap:1, wrap:0 };

test('all printable ASCII characters have built-in five-by-seven lettering', () => {
  const text = Array.from({length:95}, (_, i) => String.fromCharCode(i+32)).join('');
  const rows = banner(text, defaults, () => { throw new Error('unexpected fallback'); }).split('\n');
  assert.equal(rows.length, 7);
  assert.ok(rows.every(row => row.length === 95 * 6 - 1));
  assert.deepEqual(banner('A', defaults).split('\n'), [' ███ ','█   █','█   █','█████','█   █','█   █','█   █']);
  assert.ok(banner('a', defaults) !== banner('A', defaults));
  assert.equal(banner('', defaults), '');
});

test('outline ink follows the outside of each stroke including inside counters', () => {
  const rows = banner('O', {...defaults, style:'outline', ink:'#'}).split('\n');
  assert.equal(rows.length, 21);
  assert.ok(rows.every(row => row.length === 15));
  assert.equal(rows[0], '   #########   ');
  assert.equal(rows[1], '   #       #   ');
  assert.equal(rows[9], '# #         # #');
});

test('ink and wrapping operate on whole graphemes, with matching wide blanks', () => {
  const ink = '👩🏽‍💻';
  assert.equal(banner('A', {...defaults, ink:ink+'x'}).split('\n')[0], '　' + ink.repeat(3) + '　');
  assert.equal(banner('!', {...defaults, ink:'！'}).split('\n')[0], '　　！　　');
  assert.equal(banner('!', {...defaults, ink:'\n'}), banner('!', defaults));
  assert.equal(banner('!', {...defaults, ink:'$&'}).split('\n')[0], '  $  ');
  assert.equal(banner('A B', {...defaults, gap:6}).split('\n')[0]!.length, 25);
  assert.equal(banner('AB', {...defaults, gap:-1}).split('\n')[0]!.length, 10);
});

test('manual and wrapped lines agree and empty lines keep their place', () => {
  const wrapped = banner('ABC', {...defaults, wrap:2});
  assert.equal(wrapped, banner('AB\r\nC', defaults));
  assert.equal(wrapped, banner('AB\nC', defaults));
  assert.equal(banner('AB\n\nC', defaults).split('\n').length, 23);
  assert.equal(banner('ABC', defaults).split('\n').length, 7);
});

test('a variable-width local raster is called once per unique non-ASCII grapheme', () => {
  const seen: string[] = [];
  const bitmap = Array<string>(7).fill('1010101');
  const result = banner('中👨‍👨‍👧中é', {...defaults, wrap:2}, glyph => {
    seen.push(glyph);
    return bitmap;
  });
  assert.deepEqual(seen,['中','👨‍👨‍👧','é']);
  assert.equal(result.split('\n').length, 15);
  assert.equal(result.split('\n')[0], '█ █ █ █ █ █ █ █');
  assert.equal(banner('中', defaults, () => ['bad']), banner('中', defaults));
  assert.equal(banner('中', defaults, () => null), banner('中', defaults));
});

test('banner rendering stops before a large input or glyph fill can exhaust memory', () => {
  assert.throws(() => banner('a'.repeat(32769), defaults), /RangeError/);
  assert.throws(() => banner('A'.repeat(2000), {...defaults, style:'outline'}), /RangeError/);
  assert.throws(() => banner('A'.repeat(100), {...defaults, ink:'x'+'́'.repeat(500)}), /RangeError/);
});

test('measured block ink gets matching spaces and mixed scripts get a taller grid', () => {
  const measure = (s:string) => Array.from(s).reduce((n,g)=>n+(g===' ' ? 1 : 2),0);
  const output = banner('A中', defaults, (_, h) => Array<string>(h).fill('110'), measure);
  const rows = output.split('\n');
  assert.equal(rows.length,14);
  assert.ok(rows.every(row=>measure(row)===27));
  assert.ok(rows[0]?.startsWith('　　██████　　'));
  assert.ok(rows[0]?.endsWith('██　'));
});
