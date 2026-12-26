import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCombiningEffect, applyZalgo, COMBINING_EFFECTS } from '../src/core/combining.js';
import { restoreText } from '../src/core/restore.js';
import { TEXT_STYLES, transformTextStyle } from '../src/core/textStyles.js';
import { AppModel } from '../src/state/model.js';
import { computeResult } from '../src/ui/result.js';

test('restoration uses only style alphabets and keeps natural text, flags and variation sequences', () => {
  assert.equal(restoreText('𝓤𝓷𝓲𝓬𝓸𝓭𝓮 𝕀𝕄𝔼\n𝒶𝒷𝒸 𝐀𝟏𝟸Ⓓ ᴛᴇꜱᴛ ①②③ H₂O ℌℯℓℓℴ Ａ　９！'),
    'Unicode IME\nabc A12D test 123 H2O Hello A 9!');
  const other = 'Hello, 中文 ㍿ ﾚﾝｼﾞ résumé naïve Café e\u0301 👩🏽‍💻 🇯🇵! 1⃣ 2️⃣ 🅰️';
  assert.equal(restoreText(other), other);
  assert.equal(restoreText('Ｗｅｂ𝟚⓪𝟚⑥👩🏽‍💻'), 'Web2026👩🏽‍💻');
  assert.equal(restoreText('Ḧëḷḷö Űńíćődé'), 'Hello Unicode');
  assert.equal(restoreText('🇯🇵', 'regionalIndicator'), 'JP');
});

test('every explicit inverse can reproduce the complete forward table even when cases collide', () => {
  const ascii = Array.from({length:95}, (_, i) => String.fromCharCode(i + 32)).join('');
  for (const { id } of TEXT_STYLES) {
    const styled = transformTextStyle(ascii, id);
    assert.equal(transformTextStyle(restoreText(styled, id), id), styled, id);
  }
  assert.equal(restoreText('漢ǝ́👩🏽‍💻ꓯ', 'invertedBackwards'), 'A👩🏽‍💻é漢');
  assert.equal(restoreText('ɘↄi', 'reversedBackwards'), 'ice');
});

test('overlay removal supports all fixed marks, Zalgo and styled letters together', () => {
  const text = '汉A👩🏽‍💻';
  for (const { id, marks } of COMBINING_EFFECTS) {
    assert.equal(restoreText(applyCombiningEffect(text, marks), 'marks'), text, id);
  }
  assert.equal(restoreText('𝔸\u0336𝔹\u0336'), 'AB');
  assert.equal(restoreText(applyZalgo(text, 6, 'both', false, 8n)), text);
});

test('the last generated style can be restored exactly, across sections, including reversed and case-losing styles', () => {
  const original = 'UnIcOdE iME! 配乐🎵';
  for (const { id } of TEXT_STYLES) {
    const model = new AppModel();
    model.replaceDraft(original, 'Edit');
    model.preferences.selectedStyle = id;
    const styled = computeResult(model, 'en').output;
    model.rememberStyle(styled);
    model.replaceDraft(styled, 'Paste');
    model.activeSection = 'transformations';
    model.restoring = true;
    assert.equal(computeResult(model, 'zh-Hans').output, original, id);
    assert.equal(computeResult(model, 'zh-Hans').operation, '还原文本');
    model.activeSection = 'styles';
    assert.equal(model.restoring, false);
    model.restoring = true;
    assert.equal(computeResult(model, 'en').output, original);
    model.activeSection = 'escapes';
    model.restoring = true;
    assert.equal(model.restoring, false);
    assert.equal(computeResult(model, 'en').operation.includes('Restore'), false);
  }
});

test('selected text restores in place, in the whole input or when selected again', () => {
  const model = new AppModel();
  model.replaceDraft('前aBc后', 'Edit');
  model.setSelection(1, 4);
  model.preferences.selectedStyle = 'negativeSquared';
  const output = computeResult(model, 'en').output;
  model.rememberStyle(output, true);
  model.replaceTarget(output, 'Apply');
  model.restoring = true;
  assert.equal(computeResult(model, 'en').output, '前aBc后');
  model.setSelection(1, 1 + output.length);
  const result = computeResult(model, 'en');
  assert.equal(result.scope, 'selection');
  assert.equal(result.output, 'aBc');
  model.replaceTarget(result.output, 'Restore');
  assert.equal(model.draft, '前aBc后');
  model.undo();
  assert.equal(model.draft, '前' + output + '后');
});

test('restoration previews read the correct end of the input and never split surrogate pairs', () => {
  const model = new AppModel();
  model.restoreSource = 'invertedBackwards';
  assert.equal(model.restored('漢😀ǝɔ', 3), 'ce');
  model.restoreSource = 'auto';
  assert.equal(model.restored('𝓤𝓷𝓲', 3), 'U');
});
