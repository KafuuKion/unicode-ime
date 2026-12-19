// Source order gives each face a compact integer ID. Only repeated occurrences need a reference.
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const root = new URL('../../data/kaomoji/', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const entities = { '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&lt;': '<', '&gt;': '>' };
const restore = text => text.replace(/&(amp|quot|#x27|lt|gt);/g, key => entities[key]);
const groups = 'joy sad anger reaction love greeting action daily animal nature object style'.split(' ');
const graphemes = new Intl.Segmenter('und', { granularity: 'grapheme' });

// Classify visible graphemes without changing the text we display and copy. The Emoji
// property also covers plain digits, # and *, which are components of many text faces.
export function exclusionReason(text) {
  let count = 0, onlyEmoji = true;
  for (const { segment } of graphemes.segment(text)) {
    const base = segment.replace(/[\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Mark}\u2800]/gu, '');
    if (!base) continue;
    count++;
    if (!/^(?![#*0-9])\p{Emoji}/u.test(base) && !/^[#*0-9]\uFE0F?\u20E3/u.test(segment)) onlyEmoji = false;
    if (count >= 2 && !onlyEmoji) return null;
  }
  return count < 2 ? 'single' : 'emoji';
}

async function snapshot(name, hash) {
  const text = await read('sources/' + name + '.json');
  const blob = createHash('sha1').update('blob ' + Buffer.byteLength(text) + '\0').update(text).digest('hex');
  assert.equal(blob, hash, 'Unexpected source revision for ' + name);
  return JSON.parse(text);
}

export async function buildKaomoji(out) {
  const [ya, kan, categories, parts] = await Promise.all([
    snapshot('kaomojiya', 'e2d530b72acd8fd6f931165af6b637b405bade79'),
    snapshot('kaomojikan', '86189cb48575c8ee328c69a7d206ae892a95c6ad'),
    snapshot('category', '35d70b4595238bc74d8f5c43a147dae63e12d7ad'),
    Promise.all([1, 2, 3, 4, 5].map(n => read('lexicon/part-' + n + '.tsv'))),
  ]);
  const keys = [...new Set([...Object.keys(ya), ...Object.keys(categories)])];
  const topics = parts.flatMap(part => part.trimEnd().split(/\r?\n/)).map(line => {
    const [id, group, zh, ja, en, ...aliases] = line.split('\t');
    assert(groups.includes(group) && aliases.length === 3 && [zh, ja, en, ...aliases].every(Boolean), line);
    return { id, group, names: [zh, ja, en], terms: aliases.join('|'), items: [] };
  });
  assert.deepEqual(topics.map(t => t.id), keys, 'Every original category needs a translated name and synonyms');
  const buckets = new Map(keys.map(id => [id, new Set((ya[id] ?? []).map(restore))]));
  // Additional subjects in multiline drawings, indexed against the pinned Kaomojiya snapshot.
  const extra = {
    // All 119 multiline entries remain in their original categories. The 46 previously
    // reviewed as cute also appear in the corresponding style filter.
    cute: { yumekawa: [45,46,47,48], mochimochi: [51,52], tooime: [6,7], 'good-morning': [0,2,3,4,5],
      cafe: [10,11,12,13], sentaku: [0], haru: [74,77], kurage: [65], momonga: [12], odaijini: [10],
      tanuki: [38,39], bikibiki: [8,9], chokon: [81,85,89], owata: [58,59] },
    rabbit: { yumekawa: [45,46,47,48], odaijini: [10], chokon: [81] },
    cat: { mochimochi: [53], tooime: [6,7,8], 'good-morning': [0,1,2,3,4,5], cafe: [10,11,12,13],
      sentaku: [0,1,2,3], kuyashii: [82], paan: [44], wasshoi: [44,52], bikibiki: [8,9,10,11,40],
      chokon: [85], owata: [57,58,59] },
    cry: { owata: [58,59] }, angry: { bikibiki: [7,8,9,10,11,12,40] },
    hana: { yumekawa: [45], haru: [74] }, heart: { yumekawa: [45,47,48], chokon: [89] },
    ocha: { cafe: [11,12], tooime: [7] }, tori: { haru: [77] },
    chabudaigaeshi: { bikibiki: [7,11,12], kenmonmen: [12] },
    halloween: { kabocha: [64,65,66] },
  };
  for (const [subject, sources] of Object.entries(extra)) {
    for (const [key, indices] of Object.entries(sources)) {
      for (const index of indices) {
        const text = ya[key][index];
        assert(text.includes('\n'));
        buckets.get(subject).add(restore(text));
      }
    }
  }
  const tags = new Map();
  const cuteAA = new Set([5,13,15,20,34,35,36,37,38,39,44,45,46,52].map(n => 'aa-' + String(n).padStart(4, '0')));
  // These tags also describe subjects in the AA (multiline) and general-purpose categories.
  const subjects = {
    'ねこ': 'cat', 'いぬ': 'dog', 'うさぎ': 'rabbit', 'くま': 'kuma', 'はむすたー': 'hamusutaa',
    '星': 'star', 'ハート': 'heart', 'お茶': 'ocha', '土下座': 'dogeza', 'キラキラ': 'kirakira',
  };
  for (const row of kan) {
    for (const key of row.categories) buckets.get(key).add(row.text);
    if (cuteAA.has(row.slug)) buckets.get('cute').add(row.text);
    for (const tag of row.tags) if (Object.hasOwn(subjects, tag)) buckets.get(subjects[tag]).add(row.text);
    const words = tags.get(row.text) ?? new Set();
    for (const word of [...row.tags, ...row.reading]) words.add(word);
    tags.set(row.text, words);
  }
  const ids = new Map(), keywords = {}, excluded = new Set();
  for (const topic of topics) {
    for (const text of buckets.get(topic.id)) {
      if (excluded.has(text)) continue;
      const existing = ids.get(text);
      if (existing !== undefined) topic.items.push(existing);
      else {
        if (exclusionReason(text)) {
          excluded.add(text);
          continue;
        }
        if (tags.has(text)) keywords[ids.size] = [...tags.get(text)].join('|');
        ids.set(text, ids.size);
        topic.items.push(text);
      }
    }
    assert(topic.items.length > 0, topic.id);
  }
  assert.equal(ids.size + excluded.size, 37408);
  assert.equal([...ids.keys()].filter(t => t.includes('\n')).length, 119);
  await mkdir(out, { recursive: true });
  await Promise.all([
    writeFile(join(out, 'library.json'), JSON.stringify({ topics, keywords })),
    copyFile(new URL('NOTICE.txt', root), join(out, 'NOTICE.txt')),
  ]);
}
