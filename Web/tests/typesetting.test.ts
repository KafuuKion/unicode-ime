import test from 'node:test';
import assert from 'node:assert/strict';
import { AppModel } from '../src/state/model.js';
import { LOCALE_IDS } from '../src/localization.js';
import { sectionFromHash } from '../src/ui/standalone.js';
import { LayoutOptions, layoutResult, modes } from '../src/typesetting/layout.js';
import { dividers, paragraph, verticalText } from '../src/typesetting/flow.js';
import { frameMeasure } from '../src/typesetting/metrics.js';

const measure = frameMeasure('sans-serif');

test('all five text layouts are reachable with selection, localization, clear and restore', () => {
  assert.equal(sectionFromHash('#typesetting'),'typesetting');
  assert.deepEqual(modes, ['frame','vertical','shape','paragraph','divider']);
  const settings = new LayoutOptions();
  const model = new AppModel();
  model.activeSection = 'typesetting';
  for (const mode of modes) {
    settings.mode = mode;
    model.replaceDraft('前Hi后','Edit');
    model.setSelection(1,3);
    for (const lang of LOCALE_IDS) {
      const result = layoutResult(model,lang,settings);
      assert.equal(result.scope,'selection');
      assert.ok(result.operation && result.output);
      assert.equal(result.error,null);
      assert.equal(result.layout?.font,'sans-serif');
      model.rememberStyle(result.output);
      assert.equal(model.restored(result.output),'Hi');
    }
    model.replaceDraft('','Clear');
    assert.equal(layoutResult(model,'en',settings).output,'');
  }
});

test('vertical direction, punctuation, column height, spaces and bottom alignment', () => {
  const v = {wrap:2,rtl:true,punctuation:true,align:'top' as const,gap:0};
  assert.equal(verticalText('！？，；',{...v,wrap:0},measure),'︕\n︖\n︐\n︔');
  assert.equal(verticalText('甲乙丙。',v,measure),'丙甲\n︒乙');
  assert.equal(verticalText('甲乙\n丙。',{...v,rtl:false,punctuation:false},measure),'甲丙\n乙。');
  assert.equal(verticalText('甲乙丙',{...v,align:'bottom'},measure),'　甲\n丙乙');
});

test('paragraphs align against the longest line or wrap width and preserve manual breaks', () => {
  const p = {wrap:0,align:'right' as const,indent:0,spacing:0};
  assert.equal(paragraph('甲乙\n\n丙',p,measure),'甲乙\n\n　丙');
  assert.equal(paragraph('甲乙丙',{...p,wrap:2,align:'left',indent:1,spacing:1},measure),'　甲乙\n\n　丙');
  assert.equal(paragraph('ab',{...p,wrap:3,align:'center'},measure),'　ab');
});

test('heading dividers respect full-width lengths, preserve blank lines and never crop long titles', () => {
  const d = {mark:'=',width:5,position:'both' as const};
  assert.equal(dividers('春\n\n夏',d,measure),'=== 春 ===\n\n=== 夏 ===');
  assert.equal(dividers('春夏秋冬',{...d,width:2,position:'after'},measure),'春夏秋冬 =');
});

test('reset restores the active layout without erasing the shared font or other layouts', () => {
  const model = new AppModel();
  const prefs = model.preferences;
  const settings = new LayoutOptions();
  prefs.frameFont = 'custom';
  prefs.frameCustomFont = 'Example Font';
  prefs.frameStyle = 'square';
  prefs.frameWrap = 3;
  settings.paragraph.indent = 4;
  settings.vertical.wrap = 7;
  settings.mode = 'paragraph';
  settings.resetCurrent(prefs);
  assert.deepEqual(settings.paragraph, new LayoutOptions().paragraph);
  assert.equal(settings.vertical.wrap, 7);
  assert.equal(prefs.frameWrap, 3);
  settings.mode = 'frame';
  settings.resetCurrent(prefs);
  assert.equal(prefs.frameStyle, 'burst');
  assert.equal(prefs.frameWrap, 12);
  assert.equal(settings.vertical.wrap, 7);
  assert.equal(prefs.frameFont, 'custom');
  assert.equal(prefs.frameCustomFont, 'Example Font');
});

test('expanded paragraph spacing and indentation count toward the output limit', () => {
  const p = {wrap:1,align:'left' as const,indent:20,spacing:5};
  assert.throws(() => paragraph('甲'.repeat(11000),p,measure), /RangeError/);
  assert.equal(paragraph('甲'.repeat(11000),{...p,indent:0},measure).length, 76994);
});

test('manual line separators and tab widths match the selected layout', () => {
  const settings = new LayoutOptions();
  settings.paragraph.align = 'left';
  assert.equal(paragraph('甲\t乙\r\n丙\u2028丁\u2029戊',settings.paragraph,measure), '甲    乙\n丙\n丁\n戊');
});
