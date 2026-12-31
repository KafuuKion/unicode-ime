import test from 'node:test';
import assert from 'node:assert/strict';
import { AppModel } from '../src/state/model.js';
import { LOCALE_IDS } from '../src/localization.js';
import { sectionFromHash } from '../src/ui/standalone.js';
import { LayoutOptions, layoutResult, modes } from '../src/typesetting/layout.js';
import { dividers, paragraph, verticalText } from '../src/typesetting/flow.js';
import { frameMeasure } from '../src/typesetting/metrics.js';

const measure = frameMeasure('sans-serif');

test('all six text layouts are reachable with selection, localization, clear and restore', () => {
  assert.equal(sectionFromHash('#typesetting'),'typesetting');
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
      assert.equal(result.layout?.banner,mode==='banner');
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

test('the default banner fits the starter text into a single block', () => {
  const model = new AppModel();
  model.activeSection = 'typesetting';
  model.replaceDraft('Unicode IME','Edit');
  const settings = new LayoutOptions();
  settings.mode = 'banner';
  assert.equal(layoutResult(model,'zh-Hans',settings).output.split('\n').length,7);
});
