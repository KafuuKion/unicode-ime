// Build the public Web target first (cd Web && npm --ignore-scripts run build).
// Run node Packages/UnicodeCore/KaomojiResources.mjs [--check] from the repository root.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { Library, fold } from '../../Web/dist/assets/kaomoji/library.js';

const source = new URL('../../Web/dist/assets/kaomoji/', import.meta.url);
const target = new URL('Sources/UnicodeCore/Resources/Kaomoji/', import.meta.url);
const read = name => readFile(new URL(name, source));
const check = process.argv.includes('--check');
async function output(name, bytes) {
  const url = new URL(name, target);
  if (check) assert((await readFile(url)).equals(bytes), name + ' differs from Web');
  else await writeFile(url, bytes);
}

const data = JSON.parse(await read('library.json'));
const { faces, topics } = new Library(data);
const tags = Object.create(null);
for (const [id, value] of Object.entries(data.keywords)) {
  for (const term of new Set(fold(value).split('|'))) (tags[term] ??= []).push(Number(id));
}

// One contiguous UTF-8 resource, with byte lengths independent of embedded newlines.
// The keyboard can map this file and decode just the visible cards.
const lengths = faces.map(face => Buffer.byteLength(face.text));
const lines = faces.map(face => face.lines);
const widths = faces.map(face => Math.max(...face.text.split('\n').map(line => line.length)));
assert(lengths.every(n => n > 0 && n <= 65535));
assert([...lines, ...widths].every(n => n > 0 && n <= 255));
const index = JSON.stringify({ topics, tags, lengths, lines, widths });
const notice = await read('NOTICE.txt');
assert(notice.equals(await readFile(new URL('../../data/kaomoji/NOTICE.txt', import.meta.url))));
if (!check) await mkdir(target, { recursive: true });
await output('index.json', Buffer.from(index));
await output('faces.txt', Buffer.from(faces.map(face => face.text).join('\n') + '\n'));
await output('NOTICE.txt', notice);
console.log((check ? 'Verified ' : 'Wrote ') + faces.length + ' kaomoji in ' + topics.length + ' topics and NOTICE.txt');
