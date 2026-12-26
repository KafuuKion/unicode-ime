import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Library, groups, type Data, type Filter } from '../src/kaomoji/library.js';
import { edgeDepth, layout, locate } from '../src/kaomoji/rows.js';

const json = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const library = new Library(json('../kaomoji/library.json') as Data);
const search = (query: string, filters: Partial<Filter> = {}) =>
  library.select({ group: null, topic: null, kind: 'all', saved: null, query, ...filters });
const texts = (query: string): string[] => search(query).map(face => face.text);

test('only the stationary edge strips are masked, preserving per-card backdrop sampling', () => {
  const css = readFileSync(new URL('../../src/kaomoji/library.css', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('mask: var(--masks)'));
  assert.ok(css.includes('--fade-top, 0px') && css.includes('--fade-bottom, 0px'));
  assert.ok(css.includes('mask-size 120ms ease-out'));
  assert.ok(!/\.kao-(frame|viewport|canvas|row|card)\s*\{[^}]*(?:mask(?:-image)?|backdrop-filter):/.test(css));
  assert.ok(/\.kao-card\s*\{[^}]*backdrop-filter: var\(--card-blur\)/.test(shell));
});

test('each fade switches between off and full depth even for fractional or elastic scrolling', () => {
  assert.deepEqual([-12, 0, .25, 1, 4, 16, 31, 32, 50, 10000].map(d => edgeDepth(d, 640)),
    [0, 0, 32, 32, 32, 32, 32, 32, 32, 32]);
  assert.equal(edgeDepth(.25, 105), 21);
  assert.equal(edgeDepth(56, 105), 21);
  assert.equal(edgeDepth(32, 0), 0);
});

test('the filtered library preserves all categories and multiline items', () => {
  assert.equal(library.topics.length, 547);
  assert.equal(Object.keys(groups).length, 12);
  for (const group of Object.keys(groups)) {
    const topics = library.topics.filter(t => t.group === group);
    assert.ok(topics.length);
    for (const i of [0, 1, 2]) assert.equal(new Set(topics.map(t => t.names[i])).size, topics.length);
  }
  const actual = texts('');
  assert.equal(actual.length, 37208);
  assert.equal(new Set(actual).size, actual.length);
  assert.equal(search('', { kind: 'single' }).length, 37089);
  const saved = new Set(['☺︎', '😊', '🐰✨', '(｡♥‿♥｡)💫']);
  assert.deepEqual(search('', { saved }).map(face => face.text), ['(｡♥‿♥｡)💫']);
  const multi = search('', { kind: 'multi' });
  assert.equal(multi.length, 119);
  assert.ok(multi.every(t => t.lines === t.text.split('\n').length && t.lines > 1));
});

test('three languages, case, kana, width and synonyms share the same search', () => {
  for (const aliases of [
    ['小猫', '猫咪', 'ねこ', 'ネコ', 'ｃａｔ', 'Kitty', '猫 ﾈｺ CAT'],
    ['高兴', '开心', '嬉しい', 'うれしい', 'HAPPY', '开心 Ｈａｐｐｙ うれしい'],
    ['哭泣', '泣く', 'crying'],
    ['抱抱', 'ハグ', 'hug'],
  ]) {
    const base = texts(aliases[0]!);
    assert.ok(base.length > 0);
    for (const word of aliases.slice(1)) assert.deepEqual(texts(word), base, word);
  }
  for (const topic of library.topics) {
    assert.ok(topic.names.every(Boolean));
    assert.ok(topic.terms.length > 3);
  }
  assert.equal(search('猫 tea', { kind: 'multi' }).length, 7);
  assert.equal(search('cute', { kind: 'multi' }).length, 46);
  assert.equal(search('happy tears')[0]?.topic.id, 'happy-tears');
  assert.ok(search('good morning').some(face => face.topic.id === 'good-morning'));
  assert.equal(search('no-such-keyword-xyz').length, 0);
});

test('multiline whitespace, literal symbols, topic scoping and favorite intersection are preserved', () => {
  const cat = ' /\\_/\\\n( o.o )\n > ^ <';
  const topic = library.topics.find(t => t.id === 'cat')!;
  const saved = new Set([cat, 'ฅ•ω•ฅ']);
  const found = search('kitten', { group: 'animal', topic, kind: 'multi', saved });
  assert.equal(found.length, 1);
  assert.equal(found[0]!.text, cat);
  assert.equal(found[0]!.topic.id, 'cat');
  assert.ok(texts('ฅ•ω•ฅ').includes('ฅ•ω•ฅ'));
  assert.ok(texts('♡').some(t => t.includes('♡')));
  assert.deepEqual(search('猫', { kind: 'single', saved }).map(t => t.text), ['ฅ•ω•ฅ']);
});

test('variable-height layout covers every item once and resolves arbitrary jumps at phone and desktop widths', () => {
  const faces = search('');
  for (const width of [288, 358, 728, 760]) {
    const rows = layout(faces, width);
    assert.equal(rows[0]!.start, 0);
    assert.equal(rows.at(-1)!.end, faces.length);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      assert.ok(row.end > row.start && row.end - row.start <= 4);
      if (i) assert.equal(rows[i - 1]!.end, row.start);
      assert.equal(locate(rows, row.top + row.height - 1), i);
      assert.equal(locate(rows, row.end - 1, 'start'), i);
      for (let j = row.start; j < row.end; j++) assert.ok(row.height >= faces[j]!.lines * 21 + 38);
    }
  }
});
