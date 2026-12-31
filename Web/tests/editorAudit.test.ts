import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeTextFile } from '../src/state/draft.js';
import { AppModel } from '../src/state/model.js';
import { computeResult } from '../src/ui/result.js';
import { LayoutOptions, layoutResult } from '../src/typesetting/layout.js';

test('textarea ranges map back to unmodified CRLF input across shared editor pages', () => {
  const model = new AppModel();
  const input = '甲\r\n\r\n😀B\r\nC\r尾';
  model.replaceDraft(input, 'Import Text File');
  model.setEditorSelection(1, 3);
  assert.equal(model.target().text, '\r\n\r\n');
  model.setEditorSelection(3, 6);
  assert.equal(model.target().text, '😀B');
  model.activeSection = 'typesetting';
  const layout = layoutResult(model, 'en', new LayoutOptions());
  assert.equal(layout.scope, 'selection');
  model.rememberStyle(layout.output);
  assert.equal(model.restored(layout.output), '😀B');
  model.activeSection = 'escapes';
  model.selectedCodec = 'base64';
  const result = computeResult(model, 'en');
  assert.equal(result.output, '8J+YgEI=');
  model.replaceTarget(result.output, 'Replace Input');
  const replaced = '甲\r\n\r\n8J+YgEI=\r\nC\r尾';
  assert.equal(model.draft, replaced);
  model.undo();
  assert.equal(model.draft, input);
  model.setEditorSelection(9, 10);
  assert.equal(model.target().text, '尾');
  model.setEditorSelection(3, 3);
  assert.equal(model.target().text, input);
  model.redo();
  assert.equal(model.draft, replaced);
});

test('stale clipboard and file reads cannot overwrite edits, undo, navigation or newer requests', () => {
  const model = new AppModel();
  const first = model.beginImport();
  const second = model.beginImport();
  assert.equal(first(), false);
  assert.equal(second(), true);
  model.replaceDraft('New text', 'Edit Text');
  assert.equal(second(), false);
  model.undo();
  assert.equal(second(), false);
  const editing = model.beginImport();
  model.activeSection = 'art';
  assert.equal(editing(), false);
  model.activeSection = 'typesetting';
  const layout = model.beginImport();
  model.cancelImport();
  model.activeSection = 'styles';
  model.activeSection = 'typesetting';
  assert.equal(layout(), false);
  assert.equal(model.beginImport()(), true);
});

test('file decoding consumes one BOM and keeps following literal U+FEFF in all supported encodings', () => {
  for (const bytes of [
    [0xef,0xbb,0xbf,0xef,0xbb,0xbf,65],
    [0xfe,0xff,0xfe,0xff,0,65],
    [0xff,0xfe,0xff,0xfe,65,0],
  ]) assert.equal(decodeTextFile(Uint8Array.from(bytes)), '\uFEFFA');
  assert.equal(decodeTextFile(new TextEncoder().encode('雪\r\n😀')), '雪\r\n😀');
  assert.throws(() => decodeTextFile(Uint8Array.from([0xff,0xfe,0])));
  assert.throws(() => decodeTextFile(Uint8Array.from([0xff])));
});

test('a failed or delayed copy keeps the correct original for Restore Text', () => {
  const model = new AppModel();
  model.activeSection = 'typesetting';
  model.replaceDraft('first', 'Edit Text');
  model.rememberStyle('first layout');
  model.replaceDraft('[second]', 'Edit Text');
  model.setSelection(1, 7);
  const finish = model.prepareStyleRecall('second layout');
  assert.ok(finish);
  assert.equal(model.restored('first layout'), 'first');
  model.replaceDraft('third', 'Edit Text');
  finish();
  assert.equal(model.restored('second layout'), 'second');
  const delayed = model.prepareStyleRecall('third layout');
  assert.ok(delayed);
  model.replaceDraft('fourth', 'Edit Text');
  model.rememberStyle('fourth layout', true);
  delayed();
  assert.equal(model.restored('fourth layout'), 'fourth');
});
