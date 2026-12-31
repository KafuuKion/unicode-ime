import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBraille, encodeBraille } from '../src/core/braille.js';
import { applyTransformation, TRANSFORMATIONS } from '../src/core/operations.js';
import { decodePercent } from '../src/core/percent.js';
import { restoreText } from '../src/core/restore.js';
import { decodeTextBytes } from '../src/core/textEncoding.js';
import { AppModel } from '../src/state/model.js';
import { operationOptions } from '../src/ui/result.js';

test('every fraction tool runs its own conversion and preserves invalid input', () => {
  const options = operationOptions(new AppModel());
  const fractions = TRANSFORMATIONS.filter(tool => tool.group === 'fractions');
  const results = Object.fromEntries(fractions.map(({ id }) => {
    assert.equal(applyTransformation('1/2/3', id, options), '1/2/3');
    return [id, applyTransformation(' 1/2 ', id, options)];
  }));
  assert.deepEqual(results, {
    fractionSuperSubscript: '¹⁄₂', fractionPlainSlash: '1 / 2', fractionNumerator: '¹',
    fractionDenominator: '₂', fractionVulgar: '½',
  });
});

test('automatic restoration respects both text and emoji presentation selectors', () => {
  assert.equal(restoreText('𝐀🅰\ufe0e🅱\ufe0f𝐁'), 'A🅰\ufe0e🅱\ufe0fB');
});

test('the percent decoder includes literal invalid input in its default error message', () => {
  assert.throws(() => decodePercent('%$&'), /Invalid percent escape: %\$&$/);
  assert.throws(() => decodePercent('%$$'), /Invalid percent escape: %\$\$$/);
});

test('Braille uses only dictionary entries for whole words', () => {
  for (const word of ['constructor', 'Constructor', 'CONSTRUCTOR']) {
    const encoded = encodeBraille(word);
    assert.ok(/^[\u2800-\u283f]+$/u.test(encoded));
    assert.equal(decodeBraille(encoded), word);
  }
  assert.equal(encodeBraille('but enough in was'), '⠃ ⠢ ⠔ ⠴');
  assert.equal(decodeBraille('⠃ ⠢ ⠔ ⠴ ⠆ ⠶ ⠦'), 'but enough in was be were his');
});

test('Braille capitalization ends at numbers and resumes once per new word', () => {
  assert.equal(encodeBraille('1Ab'), '⠼⠁⠰⠠⠁⠃');
  assert.equal(encodeBraille('1AB'), '⠼⠁⠰⠠⠠⠁⠃');
  assert.equal(decodeBraille('⠠⠠⠁⠁⠼⠁⠰⠃⠉'), 'AA1bc');
  for (const input of ['1Hello', '1The', '1AB', 'AA1bc', 'AA1Bc', 'AA1bC', '2iPhone', 'X1Y2Z', 'ABC123abc456AbC']) {
    assert.equal(decodeBraille(encodeBraille(input)), input);
  }
});

test('Braille round-trips short combinations of letters and numbers', () => {
  // A and B cover cells shared with digits, including the standalone wordsign for "but".
  function check(input: string): void {
    if (input.includes('1') && /[a-z]/i.test(input)) {
      assert.equal(decodeBraille(encodeBraille(input)), input);
    }
    if (input.length < 6) for (const next of 'aAbB1') check(input + next);
  }
  check('');
});

test('Latin-1 decoding preserves each byte across chunks and subarray boundaries', () => {
  const bytes = Uint8Array.from({ length: 16387 }, (_, i) => i % 256);
  const range = bytes.subarray(1, -1);
  assert.equal(decodeTextBytes(range, 'ISO-8859-1'), Array.from(range, byte => String.fromCharCode(byte)).join(''));
});
