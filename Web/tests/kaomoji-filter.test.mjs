import test from 'node:test';
import assert from 'node:assert/strict';
import { exclusionReason } from '../scripts/kaomoji.mjs';
import { Library } from '../.test-dist/src/kaomoji/library.js';
import { readFileSync } from 'node:fs';

test('drop single graphemes and emoji sequences, keep decorated text faces', () => {
  for (const text of ['☺︎', '☺️', '😊', '☆', '𓃠', 'ꪔ̤̱', '　✨\u200b', '🇯🇵', '👨‍👩‍👧‍👦', '👍🏼', '1️⃣']) {
    assert.equal(exclusionReason(text), 'single', text);
  }
  for (const text of ['🐰✨', '✨　😊\n🎉', '🇨🇳 🇯🇵', '👩🏽‍💻💻', '🫶🏻🫶🏽', '👁️👄👁️', '1️⃣#️⃣*️⃣', '☺︎☺️']) {
    assert.equal(exclusionReason(text), 'emoji', text);
  }
  for (const text of ['(♥_♥)', '🌸(╹◡╹)🌸', '(*´ω`*)', 'T_T', ':3', '🍎*', '☆彡', ' /\\_/\\\n( o.o )\n > ^ <']) {
    assert.equal(exclusionReason(text), null, text);
  }
});

test('every source entry either passes the filter with all memberships intact or is absent', () => {
  const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const ya = read('../../data/kaomoji/sources/kaomojiya.json');
  const kan = read('../../data/kaomoji/sources/kaomojikan.json');
  const library = new Library(read('../.test-dist/kaomoji/library.json'));
  const byTopic = new Map(library.topics.map(t => [t.id, new Set(t.ids.map(id => library.faces[id].text))]));
  const expected = new Set(), single = new Set(), emoji = new Set();
  const check = (key, text) => {
    const reason = exclusionReason(text);
    if (reason) (reason === 'single' ? single : emoji).add(text);
    else {
      expected.add(text);
      assert.ok(byTopic.get(key).has(text), key);
    }
  };
  for (const [key, items] of Object.entries(ya)) {
    for (const value of items) {
      check(key, value.replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
    }
  }
  for (const { text, categories } of kan) for (const key of categories) check(key, text);
  assert.equal(single.size, 105);
  assert.equal(emoji.size, 95);
  assert.deepEqual(new Set(library.faces.map(face => face.text)), expected);
});
