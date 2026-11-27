import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBraille, encodeBraille } from '../src/core/braille.js';
import { applyCombiningEffect, applyZalgo, COMBINING_EFFECTS } from '../src/core/combining.js';
import { applyKanaMark, DEFAULT_DAKUTEN_CATEGORIES } from '../src/core/dakuten.js';
import { transformFraction } from '../src/core/fractions.js';
import { downloadAllHanDictionaries } from '../src/core/han.js';
import { interleave, INTERLEAVE_CHARACTERS } from '../src/core/interleave.js';
import { TRANSFORMATIONS } from '../src/core/operations.js';
import { tagScalarCount, toTagCharacters } from '../src/core/tag.js';
import { toFullwidth, toHalfwidth, toHiragana, toKatakana } from '../src/core/width.js';
import { AppModel } from '../src/state/model.js';
import { computeResult } from '../src/ui/result.js';
import { hanDataResponse, withHanData } from './han-fixture.js';

test('Braille follows native indicators, contractions, ambiguities, and preservation',()=>{
  assert.equal(encodeBraille('Hello 42!'),'⠠⠓⠑⠇⠇⠕ ⠼⠙⠃⠖');
  assert.equal(encodeBraille('the strong and with churching'),'⠮ ⠌⠗⠕⠝⠛ ⠯ ⠾ ⠡⠥⠗⠡⠬');
  assert.equal(decodeBraille('⠃ ⠰⠃ ⠮'),'but b the');
  assert.equal(decodeBraille('⠶⠓⠊⠶ ⠶'),'"hi" were');
  assert.equal(decodeBraille(encodeBraille('A漢👩🏽‍💻')),'A漢👩🏽‍💻');
});

test('Braille decodes long punctuation runs with the same contextual rules', () => {
  const punctuation = '⠖'.repeat(16_384);
  const decoded = '!'.repeat(16_384);
  assert.equal(decodeBraille(punctuation), decoded);
  assert.equal(decodeBraille(`⠃${punctuation}⠉ ${punctuation}⠃`), `b${decoded}c ${decoded}but`);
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
  assert.equal(interleave('one-two-three', '$& $$ $` $\'', 'replaceHyphenMinus'), "one$& $$ $` $'two$& $$ $` $'three");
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
  assert.deepEqual([...new Set(TRANSFORMATIONS.map(value=>value.group))],['kanaMarks','width','han','interleave','overlays','percent','fractions','idn','braille','tag']);
  assert.deepEqual(TRANSFORMATIONS.filter(value=>value.group==='width').map(value=>value.id),['halfwidth','fullwidth','hiragana','katakana']);
});

test('result messages reproduce special characters in invalid input literally', () => {
  const model = new AppModel();
  model.activeSection = 'escapes';
  model.escapeOperation = 'decode';
  model.replaceDraft('\\u{$& $$}', 'Edit Text');
  const escaped = computeResult(model, 'en');
  assert.equal(escaped.output, '\\u{$& $$}');
  assert.deepEqual(escaped.issues, ['Invalid Unicode escape: \\u{$& $$}']);

  model.activeSection = 'transformations';
  model.selectedTransformation = 'percentDecode';
  model.replaceDraft('%$&', 'Edit Text');
  assert.equal(computeResult(model, 'en').error, 'Invalid percent escape: %$&');
});

test('choosing Japanese to Korean downloads only that direction after Convert', async ()=>{
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  const requests: string[] = [];
  globalThis.fetch = async input => {
    const filename = new URL(String(input)).pathname.split('/').at(-1) ?? '';
    requests.push(filename.replace(/-[a-f0-9]{16}\.json$/u, ''));
    return hanDataResponse(input);
  };
  try {
    const model = new AppModel();
    model.activeSection = 'transformations';
    model.selectedTransformation = 'hanConvert';
    assert.equal(model.preferences.hanFrom, 'cn');
    assert.equal(model.preferences.hanTo, 'tw');
    await model.restoreHanDictionary();
    assert.equal(model.hanDictionaryStatus, 'unloaded');

    model.preferences.hanFrom = 'jp';
    await model.restoreHanDictionary();
    model.preferences.hanTo = 'kr';
    await model.restoreHanDictionary();
    assert.equal(model.hanDictionaryStatus, 'unloaded');
    assert.deepEqual(requests, []);

    await model.prepareHanDictionary();
    assert.deepEqual(requests.sort(), ['cjkCompatibility', 'jpToTraditional', 'traditionalToKr']);
    assert.equal(computeResult(model, 'en').lang, 'ko-KR');

    globalThis.caches = {
      match: async (input: RequestInfo | URL) => hanDataResponse(input),
    } as unknown as CacheStorage;
    const reopened = new AppModel();
    reopened.activeSection = 'transformations';
    reopened.selectedTransformation = 'hanConvert';
    reopened.preferences.hanFrom = 'tw';
    reopened.preferences.hanTo = 'hk';
    assert.equal(reopened.hanDictionaryStatus, 'unloaded');
    await reopened.restoreHanDictionary();
    assert.equal(reopened.hanDictionaryStatus, null);
    assert.equal(computeResult(reopened, 'en').lang, 'zh-Hant-HK');
    assert.equal(requests.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.caches = originalCaches;
  }
});

test('Han loading ignores stale failures, preserves the latest selection, and allows retry', async ()=>{
  const originalFetch = globalThis.fetch;
  let finishKorean = (): void => {};
  const koreanWait = new Promise<void>(resolve => { finishKorean = resolve; });
  let offline = true;
  let requests = 0;
  globalThis.fetch = async input => {
    requests++;
    if (offline && String(input).includes('/krToTraditional-')) {
      await koreanWait;
      throw new TypeError('Offline');
    }
    return hanDataResponse(input);
  };
  try {
    const model = new AppModel();
    model.activeSection = 'transformations';
    assert.equal(model.prepareHanDictionary(), null);
    assert.equal(computeResult(model, 'en').hanDictionaryStatus, null);
    assert.equal(requests, 0);

    model.selectedTransformation = 'hanConvert';
    model.preferences.hanFrom = 'kr';
    model.preferences.hanTo = 'jp';
    assert.equal(computeResult(model, 'en').hanDictionaryStatus, 'unloaded');
    const oldRequest = model.prepareHanDictionary();
    assert.equal(computeResult(model, 'en').hanDictionaryStatus, 'loading');
    assert.equal(computeResult(model, 'en').output, '');
    assert.equal(model.prepareHanDictionary(), null);

    model.preferences.hanFrom = 'cn';
    model.preferences.hanTo = 'tw';
    const currentRequest = model.prepareHanDictionary();
    model.replaceDraft('A汉字B', 'Input');
    model.setSelection(1, 3);
    await currentRequest;
    finishKorean();
    await oldRequest;
    assert.equal(computeResult(model, 'en').hanDictionaryStatus, null);
    assert.equal(computeResult(model, 'en').output, '漢字');

    model.preferences.hanFrom = 'kr';
    model.preferences.hanTo = 'jp';
    await model.prepareHanDictionary();
    assert.equal(computeResult(model, 'en').hanDictionaryStatus, 'failed');
    assert.equal(computeResult(model, 'en').output, '');
    offline = false;
    await model.prepareHanDictionary();
    assert.equal(computeResult(model, 'en').hanDictionaryStatus, null);
    assert.equal(computeResult(model, 'en').lang, 'ja-JP');
  } finally {
    finishKorean();
    globalThis.fetch = originalFetch;
  }
});

test('Han transformation uses the selection and target language through replacement and undo',()=>withHanData(async ()=>{
  const model = new AppModel();
  model.replaceDraft('A汉字B', 'Input');
  model.activeSection = 'transformations';
  model.selectedTransformation = 'hanConvert';
  model.setSelection(1, 3);
  await model.prepareHanDictionary();

  assert.equal(model.preferences.hanRegionalTerms, false);
  const initial = computeResult(model, 'zh-Hans');
  assert.equal(initial.output, '漢字');
  assert.equal(initial.scope, 'selection');
  assert.equal(initial.lang, 'zh-Hant-TW');
  model.replaceTarget(initial.output, 'Replace Input');
  assert.equal(model.draft, 'A漢字B');
  model.undo();
  assert.equal(model.draft, 'A汉字B');

  model.preferences.hanTo = 'jp';
  await model.prepareHanDictionary();
  assert.equal(computeResult(model, 'zh-Hans').lang, 'ja-JP');
  model.preferences.hanTo = model.preferences.hanFrom;
  assert.equal(computeResult(model, 'zh-Hans').output, 'A汉字B');

  model.replaceDraft('软件', 'Input');
  model.preferences.hanTo = 'tw';
  assert.equal(computeResult(model, 'zh-Hans').output, '軟件');
  model.preferences.hanRegionalTerms = true;
  const regionalRequest = model.prepareHanDictionary();
  assert.equal(computeResult(model, 'zh-Hans').output, '');
  await regionalRequest;
  assert.equal(computeResult(model, 'zh-Hans').output, '軟體');

  model.selectedTransformation = 'fullwidth';
  assert.equal(computeResult(model, 'zh-Hans').lang, null);
}));

test('a bulk download restores a failed direction for immediate Han conversion', async ()=>{
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  const saved = new Map<string, Response>();
  const match = async (url: URL): Promise<Response | undefined> => saved.get(url.href)?.clone();
  globalThis.caches = {
    match,
    open: async () => ({
      match,
      put: async (url: URL, response: Response) => { saved.set(url.href, response); },
    }),
  } as unknown as CacheStorage;
  globalThis.fetch = async input => String(input).includes('/hkToTraditional-')
    ? new Response(null, { status: 503 })
    : hanDataResponse(input);

  try {
    const model = new AppModel();
    model.activeSection = 'transformations';
    model.selectedTransformation = 'hanConvert';
    model.preferences.hanFrom = 'hk';
    model.preferences.hanTo = 'cn';
    await model.prepareHanDictionary();
    assert.equal(computeResult(model, 'en').hanDictionaryStatus, 'failed');

    globalThis.fetch = async input => hanDataResponse(input);
    await downloadAllHanDictionaries();
    assert.equal(computeResult(model, 'en').hanDictionaryStatus, 'failed');

    let requests = 0;
    globalThis.fetch = async () => {
      requests += 1;
      throw new Error('Offline');
    };
    await model.restoreHanDictionary(true);
    model.replaceDraft('軟件', 'Input');
    assert.equal(computeResult(model, 'en').output, '软件');
    assert.equal(requests, 0);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.caches = originalCaches;
  }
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
