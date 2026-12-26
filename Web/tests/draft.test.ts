import test from 'node:test';
import assert from 'node:assert/strict';
import { DRAFT_LIMIT, loadDraft, saveDraft } from '../src/state/draft.js';
import { AppModel } from '../src/state/model.js';

function withStorage(check: (data: Map<string,string>, writes: () => number) => void): void {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map<string,string>();
  let count = 0;
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, text: string) => { data.set(key, text); count++; },
    removeItem: (key: string) => { data.delete(key); count++; },
  };
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:storage});
  try { check(data, () => count); }
  finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
}

test('all three editors use one completed draft and never persist history, selections or partial edits', () => {
  withStorage((data, writes) => {
    const model = new AppModel();
    assert.equal(model.draft, 'Unicode IME');
    model.commitDraft();
    assert.equal(writes(), 0);
    let last = model.draft;
    for (const section of ['styles', 'transformations', 'escapes'] as const) {
      model.activeSection = section;
      model.replaceDraft(section, 'Edit');
      model.replaceDraft(section + ' 中文\n😀', 'Edit');
      model.setSelection(1, 3);
      assert.equal(loadDraft(), last);
      model.commitDraft();
      model.commitDraft();
      const reopened = new AppModel();
      assert.equal(reopened.draft, model.draft);
      assert.equal(reopened.canUndo, false);
      assert.equal(reopened.selection, null);
      last = model.draft;
    }
    assert.equal(writes(), 3);
    assert.equal(data.size, 1);
    model.replaceDraft('', 'Clear');
    model.commitDraft();
    assert.equal(data.size, 0);
    assert.equal(loadDraft(), 'Unicode IME');
  });
});

test('1 KiB limit is measured in UTF-8 without truncating the input or reviving an older value', () => {
  withStorage(data => {
    assert.equal(DRAFT_LIMIT, 1024);
    const model = new AppModel();
    model.activeSection = 'escapes';
    for (const exact of ['a'.repeat(1024), '語'.repeat(341) + '!', '😀'.repeat(256)]) {
      model.replaceDraft(exact, 'Edit');
      model.commitDraft();
      assert.equal(loadDraft(), exact);
      model.replaceDraft(exact + 'a', 'Edit');
      model.commitDraft();
      assert.equal(model.draft, exact + 'a');
      assert.equal(data.size, 0);
      assert.equal(loadDraft(), 'Unicode IME');
    }
    saveDraft('small');
    data.forEach((_, key) => data.set(key, 'a'.repeat(1025)));
    assert.equal(loadDraft(), 'Unicode IME');
  });
});

test('blocked local storage does not interfere with editing', () => {
  withStorage(() => {
    Object.defineProperty(globalThis, 'localStorage', {configurable:true, get() { throw new Error('blocked'); }});
    const model = new AppModel();
    assert.equal(model.draft, 'Unicode IME');
    model.replaceDraft('𝔸中', 'Edit');
    model.commitDraft();
    assert.equal(model.draft, '𝔸中');
    assert.equal(model.canUndo, true);
  });
});
