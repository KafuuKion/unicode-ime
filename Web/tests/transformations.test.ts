import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBraille, encodeBraille } from '../src/core/braille.js';
import { applyCombiningEffect, applyZalgo, COMBINING_EFFECTS } from '../src/core/combining.js';
import { applyKanaMark, DEFAULT_DAKUTEN_CATEGORIES } from '../src/core/dakuten.js';
import { transformFraction } from '../src/core/fractions.js';
import { interleave, INTERLEAVE_CHARACTERS } from '../src/core/interleave.js';
import { toHalfwidthKatakana } from '../src/core/katakana.js';

test('Braille follows native indicators, contractions, ambiguities, and preservation',()=>{
  assert.equal(encodeBraille('Hello 42!'),'⠠⠓⠑⠇⠇⠕ ⠼⠙⠃⠖');
  assert.equal(encodeBraille('the strong and with churching'),'⠮ ⠌⠗⠕⠝⠛ ⠯ ⠾ ⠡⠥⠗⠡⠬');
  assert.equal(decodeBraille('⠃ ⠰⠃ ⠮'),'but b the');
  assert.equal(decodeBraille('⠶⠓⠊⠶ ⠶'),'"hi" were');
  assert.equal(decodeBraille(encodeBraille('A漢👩🏽‍💻')),'A漢👩🏽‍💻');
});

test('all fraction outputs match signed parsing without reduction',()=>{
  assert.equal(transformFraction(' -12 / 34 ','superSubscript'),'⁻¹²⁄₃₄');
  assert.equal(transformFraction('-12 / 34','plainSlash'),'-12 / 34');
  assert.equal(transformFraction('-12/34','numerator'),'⁻¹²');
  assert.equal(transformFraction('-12/34','denominator'),'₃₄');
  assert.equal(transformFraction('1/2','vulgar'),'½');
  assert.equal(transformFraction('2/4','vulgar'),'2/4');
});

test('complete interleave catalog and all positions are grapheme-aware',()=>{
  assert.equal(INTERLEAVE_CHARACTERS.length,56);
  assert.equal(interleave('A👩🏽‍💻é','|','betweenAll'),'A|👩🏽‍💻|é');
  assert.equal(interleave('A \nB','—','replaceWhitespace'),'A——B');
  assert.equal(interleave('https://qaz.wtf/',' ','wordBoundaries'),'https :// qaz . wtf /');
  assert.equal(interleave('one-two-three','—','replaceHyphenMinus'),'one—two—three');
  assert.equal(interleave('A B\nC','','removeExisting'),'ABC');
});

test('all fixed effects exist and Zalgo is stable until seed changes',()=>{
  assert.equal(COMBINING_EFFECTS.length,31);
  assert.equal(applyCombiningEffect('é👩🏽‍💻','\u0305'),'é̅👩🏽‍💻̅');
  const first=applyZalgo('A B',2,'both',true,7n);
  assert.equal(first,applyZalgo('A B',2,'both',true,7n));
  assert.equal(Array.from(first).filter(value=>value===' ').length,1);
  assert.equal(Array.from(applyZalgo('A',99,'both',false,1n)).length,31);
});

test('dakuten categories and halfwidth Katakana preserve grapheme behavior',()=>{
  assert.equal(applyKanaMark('A。😀 ','dakuten',DEFAULT_DAKUTEN_CATEGORIES),'A゙。゙😀゙ ');
  assert.equal(applyKanaMark('é👩‍💻','handakuten',DEFAULT_DAKUTEN_CATEGORIES),'é゚👩‍💻゚');
  const converted=toHalfwidthKatakana('ガ ガ ｶﾞ パ ヴ。「テスト」・ABC ヵ');
  assert.ok(!converted.includes('ﾞ')&&!converted.includes('ﾟ'));
  assert.equal(toHalfwidthKatakana(converted),converted);
  assert.equal(toHalfwidthKatakana('ABC é 漢字 ひらがな ヵヶヮヰヱヿㇰ 😀'),'ABC é 漢字 ﾋﾗｶ゙ﾅ ヵヶヮヰヱヿㇰ 😀');
});
