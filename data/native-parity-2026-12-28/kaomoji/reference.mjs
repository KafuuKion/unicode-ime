import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { Library, groups } from '../../../Web/dist/assets/kaomoji/library.js';

const data = JSON.parse(await readFile(new URL('../../../Web/dist/assets/kaomoji/library.json', import.meta.url), 'utf8'));
const library = new Library(data);
const ids = new Map(library.faces.map((face, id) => [face.text, id]));
const select = (query, topic = null) => library.select({ query, group: null, topic, saved: null, kind: 'all' });
const topics = [];
for (const topic of library.topics) {
  for (const term of topic.terms) {
    const web = select(term, topic).map(face => ids.get(face.text));
    assert.deepEqual(web, topic.ids, topic.id + ' / ' + term);
  }
  // Each alias above returned precisely the same ordered IDs. Write that list only once.
  topics.push({ id: topic.id, terms: topic.terms, ids: topic.ids });
}
const queries = [
  '', '猫', 'ねこ', 'Kitty', '猫 ﾈｺ KITTY', '猫 tea', '开心 Ｈａｐｐｙ うれしい', 'happy tears',
  'good morning', '可爱', '抱抱', '泣く', 'dog', 'sad', 'mor', '♡', 'ฅ•ω•ฅ', '( o.o )', 'no-such-keyword-xyz',
  ...Object.values(groups).flat()
].map(query => {
  const result = select(query);
  return { query, ids: result.map(face => ids.get(face.text)), topics: result.map(face => face.topic.id) };
});
await writeFile(join(process.argv[2], 'reference.json'), JSON.stringify({ topics, queries }));
