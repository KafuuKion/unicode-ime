import test from 'node:test';
import assert from 'node:assert/strict';
import { graphemes } from '../src/core/unicode.js';
import { shapeText, type ShapeOptions } from '../src/typesetting/shapes.js';

const mono = (s: string) => graphemes(s).length;
const render = (shape: ShapeOptions['shape'], size: number, text = '字', repeat = true) =>
  shapeText(text, {shape, size, repeat}, mono);
const styles = ['triangle', 'heart', 'diamond', 'steps', 'wave'] as const;

test('triangle, diamond and heart have symmetric rows and the heart has two lobes', () => {
  assert.equal(render('triangle', 5), '　　字\n　字字字\n字字字字字');
  assert.equal(render('diamond', 5), render('triangle', 5) + '\n　字字字\n　　字');
  assert.equal(render('heart', 5), '　字　字\n字字字字字\n　字字字\n　　字');
  for (const shape of ['triangle','diamond','heart'] as const) {
    for (let size = 5; size <= 31; size += 2) {
      const rows = render(shape, size).split('\n');
      assert.ok(rows.includes('字'.repeat(size)));
      for (const row of rows) {
        const padded = row.padEnd(size, '　');
        assert.equal(padded, Array.from(padded).reverse().join(''));
      }
    }
  }
});

test('stairs descend to the right and a wave returns to its initial column', () => {
  assert.equal(render('steps', 5), '字\n　字\n　　字\n　　　字\n　　　　字');
  const wave = render('wave', 13).split('\n');
  assert.equal(wave[0], wave.at(-1));
  assert.equal(wave[4]!.length, 13);
  assert.equal(wave[12]!.indexOf('字'), 0);
});

test('manual breaks start fresh patterns and optional repetition fills the last group', () => {
  assert.equal(render('triangle', 5, '甲\r\n\n乙'), render('triangle', 5, '甲') + '\n\n' + render('triangle', 5, '乙'));
  const filled = render('steps', 5, '甲乙丙丁戊己');
  assert.equal(filled.replace(/\s/g,''), '甲乙丙丁戊己甲乙丙丁');
  assert.equal(render('steps', 5, ''), '');
});

test('non-repeating shapes preserve all user graphemes in reading order over multiple groups', () => {
  const input = '甲👩🏽‍💻é🇨🇳'.repeat(22);
  for (const style of styles) {
    const output = render(style, 7, input, false);
    assert.ok(output.includes('\n\n'));
    assert.equal(output.replace(/\s/g,''), input);
    assert.equal(output.split('👩🏽‍💻').length, 23);
    assert.equal(output.split('é').length, 23);
  }
});

test('mixed-width glyphs stay centered in their cells without cumulative rounding errors', () => {
  const advance = (s: string) => s === 'i' ? 4.5 : s === ' ' ? 5 : s === '\u200a' ? 1 : 18;
  const rows = shapeText('i中i', {shape:'triangle',size:31,repeat:true}, advance).split('\n');
  const last = rows.at(-1)!;
  let width = 0, column = 0;
  for (const g of last) {
    if (g === 'i' || g === '中') {
      assert.ok(Math.abs(width + advance(g)/2 - (column + .5)*18) <= .5);
      column++;
    }
    width += advance(g);
  }
  assert.equal(column, 31);
});

test('sizes are normalized and oversized shapes fail before expanding the whole input', () => {
  assert.equal(render('heart', 0), render('heart', 5));
  assert.equal(render('heart', 30), render('heart', 31));
  assert.equal(render('triangle', 999), render('triangle', 31));
  assert.throws(() => render('steps', 7, '甲'.repeat(32769)), /RangeError/);
  assert.throws(() => render('diamond', 31, 'e' + '\u0301'.repeat(1024)), /RangeError/);
});

test('shape tabs occupy two full-width cells and Unicode breaks start a new shape', () => {
  assert.equal(render('steps',5,'甲\t乙\u2028丙',false), render('steps',5,'甲　　乙\n丙',false));
});
