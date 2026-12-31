import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameSizeError, verticalRows, frameFamily, frameText, type FrameOptions } from '../src/core/frame.js';
import { graphemes } from '../src/core/unicode.js';
import { AppModel } from '../src/state/model.js';
import { DEFAULT_PREFERENCES, normalizePreferences } from '../src/state/preferences.js';
import { layoutResult, LayoutOptions } from '../src/typesetting/layout.js';
import { computeResult } from '../src/ui/result.js';

const mono = (text: string): number =>
  graphemes(text).reduce((width, glyph) => width + (glyph.charCodeAt(0) < 128 ? 1 : 2), 0);
const render = (text: string, overrides: Partial<FrameOptions> = {}) =>
  frameText(text, { ...DEFAULT_PREFERENCES, ...overrides }, mono);

test('classic burst in a two-column CJK font and empty input', () => {
  assert.equal(render('突然の死'), '＿人人人人人人＿\n＞　突然の死　＜\n￣Y^Y^Y^Y^Y^Y^￣');
  assert.equal(render(''), '');
});

test('wrap uses measured advances and keeps original breaks, blank lines and clusters', () => {
  const proportional = (s: string) => mono(s) + (s.match(/W/g)?.length ?? 0);
  const result = frameText('WWii\r\n\n👩🏽‍💻é中\n', { ...DEFAULT_PREFERENCES, frameWrap:2 }, proportional);
  assert.deepEqual(result.split('\n').slice(1,-1).map(row=>row.slice(1,-1).trim()),
    ['WW','ii','','👩🏽‍💻é','中','']);
  assert.equal(render('甲乙丙丁\n甲', {frameWrap:0}).split('\n').length, 4);
  assert.equal(render('甲'.repeat(13)).split('\n').length, 4);
});

test('square corners meet short, odd-width and centered rows with optional padding', () => {
  const rows = render('ABC\n字', { frameStyle:'square', framePadding:true, frameCenter:true }).split('\n');
  assert.equal(rows.length, 6);
  assert.ok(rows.every(row=>mono(row) === mono(rows[0]!)));
  assert.ok(rows[0]!.startsWith('┌') && rows.at(-1)!.endsWith('┘'));
  assert.equal(rows[3], '│　　字　　│');
  assert.ok(render('甲乙', {framePadding:true}).startsWith('　＿人人人＿'));
});

test('vertical flow fills the right column first and keeps compound glyphs intact', () => {
  const rows = render('甲👩🏽‍💻丙。', {frameVertical:true, frameWrap:2}).split('\n');
  assert.equal(rows[1], '＞ 丙  甲 ＜');
  assert.equal(rows[2], '＞ ︒  👩🏽‍💻 ＜');
  const tag = render('甲乙\n丙丁', {frameStyle:'tanzaku'});
  assert.ok(tag.startsWith('┏━-┷-━┓\n┃ 丙  甲 ┃'));
  assert.ok(tag.endsWith('┗━━━━┛'));
});

test('stress arrows lead into framed text and repeat short input', () => {
  const lines = render('a\nb\nc\nd\ne', {frameStyle:'stress'}).split('\n');
  assert.deepEqual(lines.slice(0,8).map(value=>value.trim()), ['a','↘','b','↙','c','↘','d','↙']);
  assert.ok(lines[9]!.includes('e'));
  assert.equal(render('甲', {frameStyle:'stress'}).split('甲').length, 6);
});

test('font family names are quoted as a single CSS family with a generic fallback', () => {
  assert.equal(frameFamily(DEFAULT_PREFERENCES), 'sans-serif');
  assert.equal(frameFamily({...DEFAULT_PREFERENCES,frameFont:'custom',frameCustomFont:'  '}),'sans-serif');
  const prefs = normalizePreferences({frameStyle:'unknown',frameFont:'custom',frameCustomFont:'A,B',frameWrap:999},'ja');
  assert.equal(frameFamily(prefs), '"A,B", sans-serif');
  assert.equal(prefs.frameStyle, 'burst');
  assert.equal(prefs.frameWrap, 200);
  assert.equal(normalizePreferences({frameFont:42,frameWrap:-1},'en').frameWrap, 0);
  assert.equal(normalizePreferences({frameWrap:NaN},'en').frameWrap, 12);
});

test('selection, replacement, restoration and switching to a non-frame result', () => {
  const model = new AppModel();
  model.activeSection = 'typesetting';
  model.replaceDraft('前甲乙后','Edit');
  model.setSelection(1,3);
  const result = layoutResult(model,'zh-Hans',new LayoutOptions());
  assert.equal(result.scope,'selection');
  assert.equal(result.operation,'文字边框');
  assert.equal(result.layout?.font,'sans-serif');
  assert.equal(result.output,render('甲乙'));
  model.rememberStyle(result.output,true);
  model.replaceTarget(result.output, 'Replace');
  assert.equal(model.draft, '前' + result.output + '后');
  model.activeSection = 'transformations';
  model.restoring = true;
  assert.equal(computeResult(model,'zh-Hans').output,'前甲乙后');
  model.restoring = false;
  model.selectedTransformation = 'halfwidth';
  assert.equal(computeResult(model,'zh-Hans').layout,undefined);
});

test('large sparse rectangles are rejected before filling out the grid', () => {
  const model = new AppModel();
  model.activeSection = 'typesetting';
  model.preferences.frameWrap = 0;
  model.replaceDraft('甲'.repeat(1000) + '\n'.repeat(1000),'Edit');
  for (const vertical of [false,true]) {
    model.preferences.frameVertical = vertical;
    const result = layoutResult(model,'zh-Hans',new LayoutOptions());
    assert.ok(result.error?.includes('边框过大'));
    assert.equal(result.output,'');
  }
});

test('a wide grapheme cannot expand every vertical cell past the layout budget', () => {
  const cluster = '👩‍'.repeat(300) + '👩';
  const width = (text: string) => text === cluster ? 600 : mono(text);
  const options = { wrap:1, rtl:true, gap:0, align:'top' as const, punctuation:false };
  let failure: unknown;
  try { verticalRows([cluster + '甲'.repeat(900)], options, width); }
  catch (error) { failure = error; }
  assert.ok(failure instanceof FrameSizeError);
});
