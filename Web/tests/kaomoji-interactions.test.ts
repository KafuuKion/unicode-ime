import test from 'node:test';
import assert from 'node:assert/strict';
import { KaomojiPage } from '../src/kaomoji/page.js';
import { Library } from '../src/kaomoji/library.js';

const library = new Library({ topics: [
  { id: 'cat', group: 'animal', names: ['猫', 'ねこ', 'Cat'], terms: 'kitty', items: ['(⊙_⊙)', '(•ω•)'] },
], keywords: {} });

async function withPage(run: (page: KaomojiPage, notices: string[], frames: Set<number>) => void | Promise<void>): Promise<void> {
  const frames = new Set<number>();
  let frame = 0;
  const node = () => ({
    dataset: {}, classList: { add() {}, remove() {} }, style: { setProperty() {}, getPropertyValue: () => '' },
    setAttribute() {}, append() {}, addEventListener() {}, focus() {}, select() {},
    open: false, showModal() { this.open = true; }, close() { this.open = false; },
    replaceChildren(...children: unknown[]) { this.children = children; },
    children: [] as unknown[],
  });
  const stubs = {
    document: { createElement: node, createElementNS: node, createTextNode: node },
    requestAnimationFrame() { frames.add(++frame); return frame; },
    cancelAnimationFrame(id: number) { frames.delete(id); },
    ResizeObserver: class { observe() {} },
    navigator: { clipboard: { writeText: (text: string) => text === 'allowed' ? Promise.resolve() : Promise.reject() } },
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(stubs)) Object.defineProperty(globalThis, key, { configurable: true, value });
  try {
    const notices: string[] = [];
    const root = node() as unknown as HTMLElement;
    const tools = node() as unknown as HTMLElement;
    await run(new KaomojiPage(root, tools, library, text => notices.push(text)), notices, frames);
  } finally {
    for (const key of Object.keys(stubs)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test('a late clipboard result respects a newer copy, dialog or section change', () => withPage(async (page, notices) => {
  const dialog = page['dialog'];
  await Promise.all([page['copy']('denied'), page['copy']('allowed')]);
  assert.deepEqual(notices, ['Kaomoji copied']);
  assert.equal(dialog.open, false);

  const pending = page['copy']('denied');
  page['goToNumber']();
  await pending;
  assert.equal(dialog.open, true);
  assert.equal(dialog.children[1]?.className, 'kao-jump');
  page.setActive(false);
  assert.equal(dialog.open, false);

  page.setActive(true);
  const leaving = page['copy']('denied');
  page.setActive(false);
  await leaving;
  assert.equal(dialog.open, false);

  page.setActive(true);
  const drawing = '  (•ω•)\n  ⊂ ⊃';
  await page['copy'](drawing);
  assert.equal(dialog.open, true);
  assert.equal((dialog.children[1] as HTMLTextAreaElement).value, drawing);
}));

test('an immediate filter change consumes the scheduled search refresh', () => withPage((page, _, frames) => {
  Object.assign(page['grid'].seek, { parentElement: {} });
  page['search'].value = 'kitty';
  page['schedule']();
  page['schedule']();
  assert.equal(frames.size, 1);
  page['choose']('animal');
  assert.equal(frames.size, 0);
  assert.equal(page['grid'].count, 2);
}));

test('keyboard navigation preserves the action and leaves browser shortcuts alone', () => withPage(page => {
  const grid = page['grid'];
  let focused = '';
  Object.assign(grid.viewport, { clientWidth: 320, clientHeight: 0 });
  Object.assign(grid['canvas'], {
    querySelectorAll: () => [],
    querySelector: (selector: string) => ({ focus: () => { focused = selector; } }),
  });
  grid.show(library.faces, 'all');
  for (const action of ['.kao-star', '.kao-topic', '.kao-copy']) {
    const tile = { dataset: { index: '0' } };
    const target = { closest: (selector: string) => selector === '.kao-card' ? tile : selector === action ? target : null };
    const event = { target, key: 'ArrowRight', preventDefault() {} };
    grid['keydown'](event as unknown as KeyboardEvent);
    assert.equal(focused, '[data-index="1"] ' + action);
    focused = '';
    grid['keydown']({ ...event, altKey: true } as unknown as KeyboardEvent);
    assert.equal(focused, '');
  }
}));
