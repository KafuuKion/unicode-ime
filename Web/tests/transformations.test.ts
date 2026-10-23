import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBraille, encodeBraille } from '../src/core/braille.js';
import { applyCombiningEffect, applyZalgo, COMBINING_EFFECTS } from '../src/core/combining.js';
import { applyKanaMark, DEFAULT_DAKUTEN_CATEGORIES } from '../src/core/dakuten.js';
import { transformFraction } from '../src/core/fractions.js';
import { interleave, INTERLEAVE_CHARACTERS } from '../src/core/interleave.js';
import { TRANSFORMATIONS } from '../src/core/operations.js';
import { tagScalarCount, toTagCharacters } from '../src/core/tag.js';
import { toFullwidth, toHalfwidth, toHiragana, toKatakana } from '../src/core/width.js';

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

test('dakuten categories preserve grapheme behavior',()=>{
  assert.equal(applyKanaMark('A。😀 ','dakuten',DEFAULT_DAKUTEN_CATEGORIES),'A゙。゙😀゙ ');
  assert.equal(applyKanaMark('é👩‍💻','handakuten',DEFAULT_DAKUTEN_CATEGORIES),'é゚👩‍💻゚');
});

test('transformation groups follow the catalog order with Tag last',()=>{
  assert.deepEqual([...new Set(TRANSFORMATIONS.map(value=>value.group))],['kanaMarks','width','interleave','overlays','percent','fractions','idn','braille','tag']);
  assert.deepEqual(TRANSFORMATIONS.filter(value=>value.group==='width').map(value=>value.id),['halfwidth','fullwidth','hiragana','katakana']);
});

test('half-width narrows every form and voices Katakana with combining marks',()=>{
  const converted=toHalfwidth('ＡＢＣ　１２３！～￥ ガ ガ ｶﾞ パ ヴ ヷ。「テスト」・ー ㄱ ←');
  assert.equal(converted,'ABC 123!~¥ ｶ゙ ｶ゙ ｶ゙ ﾊ゚ ｳ゙ ﾜ゙｡｢ﾃｽﾄ｣･ｰ ﾡ ￩');
  assert.ok(!converted.includes('ﾞ')&&!converted.includes('ﾟ'));
  assert.equal(toHalfwidth(converted),converted);
  assert.equal(toHalfwidth('ひらがな ヵヶヮヰヱヸヿ 漢字 é é 😀\n'),'ひらがな ヵヶヮヰヱヸヿ 漢字 é é 😀\n');
});

test('full-width is the reverse of half-width and composes voiced Katakana',()=>{
  assert.equal(toFullwidth('AB 1!~¥ ｶﾞ ﾊﾟ ｳﾞ ﾜﾞ ｶ゙｡｢ﾃｽﾄ｣･ｰ ﾡ ￩ ﾞ'),'ＡＢ　１！～￥　ガ　パ　ヴ　ヷ　ガ。「テスト」・ー　ㄱ　←　゛');
  const wide='ＡＢＣ　ガパヴヷ。「テスト」・ーㄱ←';
  assert.equal(toFullwidth(toHalfwidth(wide)),wide);
  const narrow='ABC ｶ゙ﾊ゚｡｢ﾃｽﾄ｣･ｰﾡ￩';
  assert.equal(toHalfwidth(toFullwidth(narrow)),narrow);
  assert.equal(toFullwidth(toFullwidth(narrow)),toFullwidth(narrow));
  assert.equal(toFullwidth('ひらがな 漢字 😀\n'),'ひらがな　漢字　😀\n');
});

test('voicing marks combine after half-width Katakana and otherwise keep their own width pair',()=>{
  const D='゙',H='゚';
  // Standalone: the half-width and spacing marks trade places, wherever they stand.
  assert.equal(toHalfwidth('゛゜ A゛ か゜ ガ゛'),`ﾞﾟ Aﾞ かﾟ ｶ${D}ﾞ`);
  assert.equal(toFullwidth('ﾞﾟ Aﾞ かﾟ'),'゛゜　Ａ゛　か゜');
  // After a half-width Katakana letter (or one narrowing to it), every form becomes the combining mark.
  assert.equal(toHalfwidth('カ゛ ハ゜ ｶ゛ ﾊﾟ ｱ゛ ｰ゛'),`ｶ${D} ﾊ${H} ｶ${D} ﾊ${H} ｱ${D} ｰ${D}`);
  assert.equal(toFullwidth('ｶ゛ ﾊ゜ ｶﾞ ﾊ゚ ｱﾞ'),`ガ　パ　ガ　パ　ア${D}`);
  // A combining mark after another letter stays where it is.
  assert.equal(toHalfwidth(`A${D}`),`A${D}`);
  assert.equal(toFullwidth(`A${D}`),`Ａ${D}`);
  for(const value of ['゛゜ A゛ ガ゛ カ゛ ｶ゛ ﾊﾟ ｰ゛','ﾞﾟ Aﾞ ｶ゛ ﾊ゜ ｱﾞ']){
    const narrow=toHalfwidth(value),wide=toFullwidth(value);
    assert.equal(toHalfwidth(narrow),narrow);
    assert.equal(toFullwidth(wide),wide);
    assert.equal(toHalfwidth(toFullwidth(narrow)),narrow);
  }
  // Kana conversions join a mark to a half-width letter in any form, and leave standalone marks alone.
  assert.equal(toHiragana('ｶ゛ ﾊ゜ ｶﾞ カ゛ ゛'),'が ぱ が か゛ ゛');
  assert.equal(toKatakana('か゛ ﾞ'),'カ゛ ﾞ');
});

test('width conversions follow the Unicode compatibility pairs',()=>{
  for(let value=0;value<0x10000;value+=1){
    if(value>=0xd800&&value<=0xdfff) continue;
    const scalar=String.fromCodePoint(value);
    for(const convert of [toHalfwidth,toFullwidth]){
      const output=convert(scalar);
      // Standalone voicing marks pair ﾞﾟ with the spacing ゛゜, which only look the same.
      if(output!==scalar&&![0xff9e,0xff9f,0x309b,0x309c].includes(value)) assert.equal(output.normalize('NFKD'),scalar.normalize('NFKD'),value.toString(16));
    }
  }
  for(let value=0xff01;value<=0xffee;value+=1){
    const scalar=String.fromCodePoint(value);
    if(scalar.normalize('NFKC')===scalar) continue;
    const convert=value<=0xff60||(value>=0xffe0&&value<=0xffe6)?toHalfwidth:toFullwidth;
    assert.ok(convert(scalar)!==scalar,value.toString(16));
  }
});

test('Hiragana and Katakana convert only Kana, including half-width and decomposed forms',()=>{
  assert.equal(toHiragana('カタカナ ヴァ ヵヶ ヽヾ ヷ ｶﾞｷﾞｰ ・ー ABC 漢字'),'かたかな ゔぁ ゕゖ ゝゞ わ゙ がぎー ・ー ABC 漢字');
  assert.equal(toKatakana('ひらがな ゔぁ ゕゖ ゝゞ わ゙ ゟ ABC ｶ'),'ヒラガナ ヴァ ヵヶ ヽヾ ヷ ゟ ABC ｶ');
  assert.equal(toKatakana(toHiragana('ヷヸヹヺ')),'ヷヸヹヺ');
  assert.equal(toHiragana(String.fromCodePoint(0x1b164)),String.fromCodePoint(0x1b150));
  for(const convert of [toHiragana,toKatakana]){
    const once=convert('カタカナ ひらがな ﾊﾟ');
    assert.equal(convert(once),once);
  }
});

test('tag characters hide printable ASCII and count what they hid',()=>{
  const output=toTagCharacters('A~ é');
  assert.deepEqual(Array.from(output,value=>value.codePointAt(0)),[0xe0041,0xe007e,0xe0020,0xe9]);
  assert.equal(tagScalarCount(output),3);
});
