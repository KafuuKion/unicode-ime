// Usage: node scripts/measure-web-page-options.mjs <directory with the three source files>
// Source identities are Git blob IDs. Only aggregates are exported.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { runInNewContext } from 'node:vm';

const folder = process.argv[2];
if (!folder) throw new Error('Pass the directory containing the three JSON files.');
const dist = new URL('../Web/dist/', import.meta.url);
const read = path => readFileSync(new URL(path, dist));
function size(input) {
  const bytes = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return {
    raw: bytes.length, gzip9: gzipSync(bytes, { level: 9 }).length,
    brotli6: brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }).length,
  };
}
function total(files) {
  const counts = { raw: 0, gzip9: 0, brotli6: 0 };
  for (const file of files) {
    const entry = size(read(file));
    for (const key of Object.keys(counts)) counts[key] += entry[key];
  }
  return { files: files.length, ...counts };
}
const context = { self: { registration: { scope: 'https://unicode.test/' }, addEventListener() {} }, URL };
const sw = read('service-worker.js').toString();
const manifest = runInNewContext(sw + '\n({shell:SHELL,designs:DESIGNS})', context);
const precache = [...new Set(manifest.shell.map(path => path === './' ? './index.html' : path))];
const app = {
  precache: total(precache),
  designs: Object.fromEntries(Object.entries(manifest.designs).map(([key, files]) => [key, total(files)])),
  currentCatalogJS: size(read('assets/ui/catalog.js')),
  currentResultsJS: size(read('assets/ui/results.js')),
  currentByteToolsJS: size(read('assets/core/textEncoding.js')),
};

const sources = {};
function load(name, upstream, expected) {
  const file = readFileSync(join(folder, name));
  const id = createHash('sha1').update('blob ' + file.length + '\0').update(file).digest('hex');
  if (id !== expected) throw new Error('Source changed: ' + name + ' ' + id);
  sources[name] = { upstream, gitBlob: id, bytes: size(file) };
  return file.toString();
}
const entries = JSON.parse(load('kaomojikan.json', 'https://github.com/kaomojikan/kaomoji-data/blob/main/kaomoji.json','86189cb48575c8ee328c69a7d206ae892a95c6ad'));
const categories = JSON.parse(load('kaomojiya.json', 'https://github.com/kaomojiya-collection/kaomoji-collection/blob/main/kaomoji.json','e2d530b72acd8fd6f931165af6b637b405bade79'));
const art = load('reviewed.jsonl', 'https://github.com/Unjuno/open-text-art-dataset/blob/main/data/reviewed/v0.1.jsonl', 'e754db22bfe02956a03d079220d22efc5c942181').trim().split('\n').map(line => JSON.parse(line));
const multiline = text => text.split(/\r\n|[\r\n\u2028\u2029]/).filter(line => line.trim()).length >= 2;
const hasEntity = text => /&(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]+);/i.test(text);
const fromK = entries.map(row => [row.text, ...row.categories]);
const fromY = Object.entries(categories).flatMap(([key, list]) => list.map(text => [text, key]));
function summarize(rows) {
  const groups = new Map();
  for (const [text, ...labels] of rows) {
    const tags = groups.get(text) ?? new Set();
    for (const tag of labels) tags.add(tag);
    groups.set(text, tags);
  }
  const texts = [...groups.keys()];
  const multi = texts.filter(multiline);
  return {
    rows: rows.length, unique: texts.length, single: texts.length - multi.length,
    multiline: multi.length, multilineWithEntity: multi.filter(hasEntity).length,
    hasEntity: texts.filter(hasEntity).length,
    compact: size(JSON.stringify([...groups].map(([text, tags]) => [text, ...tags]))),
  };
}
const groupA = ['cute','animal','tereru','ryosangata','kirakira','nadenade','suki','tehepero'];
const groupB = ['cute','yumekawa','mochimochi','cat','rabbit','kuma','animal','happy','shy','heart','hug'];
const selection = [
  ...fromK.filter(([text,...tags]) => !multiline(text) && tags.some(t => groupA.includes(t))),
  ...fromY.filter(([text,tag]) => !multiline(text) && groupB.includes(tag)),
];
const union = [...fromK, ...fromY];
// Keep review labels separate from text. Reject stale source positions and duplicate rows.
const decisions = JSON.parse(readFileSync(new URL('../data/web-page-assessment-2026-12-19/multiline-review.json', import.meta.url)));
const reviewed = new Set();
const accepted = [];
const byDecision = {};
const bySlug = new Map(entries.map(row => [row.slug, row.text]));
for (const row of decisions) {
  const [key, index] = row.标识.split('+');
  const value = row.来源 === 'kaomojikan' ? bySlug.get(key) : categories[key]?.[Number(index)];
  if (!value || !multiline(value) || reviewed.has(value) || row.含HTML实体 !== hasEntity(value)) {
    throw new Error('Incorrect review reference ' + row.标识);
  }
  reviewed.add(value);
  byDecision[row.分级] = (byDecision[row.分级] ?? 0) + 1;
  if (row.分级 === '候选') accepted.push(value);
}
if (union.some(([text]) => multiline(text) && !reviewed.has(text))) throw new Error('Multiline review incomplete');
const kaomoji = {
  kaomojikan: { ...summarize(fromK), aaCategoryRows: entries.filter(e => e.categories.includes('aa')).length },
  kaomojiya: { ...summarize(fromY), categories: Object.keys(categories).length },
  union: summarize(union), multilineOnly: summarize(union.filter(([text]) => multiline(text))),
  themeSubset: { ...summarize(selection), groupA, groupB },
  visualReview: { byDecision, withLeadingSpaces: [...reviewed].filter(text => /^\s/u.test(text)).length,
    candidateTextWithEntities: accepted.filter(hasEntity).length,
    selected: summarize(union.filter(([text]) => accepted.includes(text))) },
  unjuno: { rows:art.length, multiline:art.filter(a => multiline(a.art)).length,
    multilineOriginalCC0:art.filter(a => multiline(a.art) && a.source_type==='original' && a.license==='CC0-1.0').length },
};

// Synthetic single-byte ASCII sample. This is a byte-count experiment, not a product renderer.
// 24-bit case: every cell has a different foreground. In the second case,
// each four-cell group has one foreground and a single span.
function exportSize(columns, rows, run) {
  const chars = ' .:-=+*#%@';
  const lines = [];
  let spans = 0;
  for (let y = 0; y < rows; y++) {
    let row = '';
    for (let x = 0; x < columns; x += run) {
      const index = columns * y + x;
      const color = ((index * 9973) % 0x1000000).toString(16).padStart(6,'0');
      const glyphs = Array.from({ length: Math.min(run, columns - x) }, (_,i) => chars[(index + i) % chars.length]).join('');
      row += '<span style="color:#' + color + '">' + glyphs + '</span>';
      spans++;
    }
    lines.push(row);
  }
  const html = '<!doctype html><meta charset="utf-8"><pre style="font:16px/1 monospace;background:#111">' + lines.join('\n') + '</pre>';
  return { spans, bytes: Buffer.byteLength(html) };
}
const output = [[80,40],[160,80],[320,160]].map(([columns,rows])=>({
  columns,rows,cells:columns*rows,asciiTextBytes:columns*rows+rows-1,
  perCell:exportSize(columns,rows,1),fourCellRuns:exportSize(columns,rows,4),
}));
const rgba = [[4000,3000],[1600,1200],[160,80]].map(([width,height])=>({width,height,bytes:width*height*4}));
console.log(JSON.stringify({ app, sources, kaomoji, output, rgba }, null, 2));
