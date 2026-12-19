// Run from Web after the public build. Verify every translated title/alias against its topic.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { brotliCompressSync, constants } from 'node:zlib';
import { runInNewContext } from 'node:vm';
import { Library } from '../dist/assets/kaomoji/library.js';
import { layout } from '../dist/assets/kaomoji/rows.js';

const sw = await readFile('dist/service-worker.js', 'utf8');
const self = { registration: { scope: 'https://unicode.test/' }, addEventListener() {} };
const { shell, files } = runInNewContext(sw + '\n({ shell: SHELL, files: KAOMOJI_FILES })', { self, URL });
const notice = './assets/kaomoji/NOTICE.txt';
assert(shell.includes(notice) && shell.includes('./OpenCC-LICENSE.txt'));
assert(!files.includes(notice) && !shell.some(url => url.includes('/kaomoji/') && url !== notice));
assert.deepEqual(await readFile('dist/' + notice), await readFile('../data/kaomoji/NOTICE.txt'));
async function size(paths) {
  const total = { files: paths.length, raw: 0, brotli6: 0 };
  for (const path of paths) {
    const bytes = await readFile('dist/' + path);
    total.raw += bytes.length;
    total.brotli6 += brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }).length;
  }
  return total;
}
const data = JSON.parse(await readFile('dist/assets/kaomoji/library.json', 'utf8'));
const library = new Library(data);
const select = (query, kind = 'all', topic = null) => library.select({ query, kind, group: null, topic, saved: null });
const faces = select('');
const groups = new Set(library.topics.map(t => t.group));
let keys = 0;
for (const topic of library.topics) {
  for (const term of topic.terms) {
    assert.equal(select(term, 'all', topic).length, topic.ids.length, topic.id + ' / ' + term);
    keys++;
  }
}
const samples = ['', '猫', 'ねこ', 'kitty', '猫 ﾈｺ KITTY', '猫 tea', 'Happy tears', '抱抱', '可爱'];
const queries = samples.map(query => ({ query, all: select(query).length, multi: select(query, 'multi').length }));
// Warm the runtime before measuring. These are CPU timings, excluding DOM, paint and network.
const timings = [];
for (let i = 0; i < 12; i++) {
  for (const query of samples) {
    const start = performance.now();
    const result = select(query);
    layout(result, 358);
    if (i >= 2) timings.push(performance.now() - start);
  }
}
timings.sort((a, b) => a - b);
const percentile = n => Number(timings[Math.ceil(timings.length * n / 100) - 1].toFixed(2));
console.log(JSON.stringify({
  runtime: process.version, faces: faces.length, single: select('', 'single').length, multi: select('', 'multi').length,
  groups: groups.size, topics: library.topics.length, topicSearchKeysChecked: keys,
  shell: await size([...new Set(shell.map(path => path === './' ? './index.html' : path))]),
  firstVisit: await size(files),
  dictionary: await size(files.filter(path => path.endsWith('.json'))),
  queries, searchAndLayoutMs: { samples: timings.length, p50: percentile(50), p95: percentile(95), max: percentile(100) },
}, null, 2));
