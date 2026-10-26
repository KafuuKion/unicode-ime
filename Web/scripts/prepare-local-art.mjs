import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

// Prepares the local edition's Snow Miku art from a checkout of the skin, into local-art/snow-miku/ (or
// $UNICODE_IME_LOCAL_ART/snow-miku/). Nothing it writes may be published: the character is licensed for personal
// use, and the sweet-shaped balloons adapt third-party artwork. Both folders are ignored by Git.
//
//   node scripts/prepare-local-art.mjs <skin folder>        (or set SNOW_MIKU_SKIN)
//
// Converting the character needs sharp; set SHARP_PATH to its package folder if it is not installed here.
const skin = process.argv[2] ?? process.env.SNOW_MIKU_SKIN;
if (!skin) throw new Error('Pass the Snow Miku skin folder, or set SNOW_MIKU_SKIN');
const out = join(process.env.UNICODE_IME_LOCAL_ART ?? 'local-art', 'snow-miku');
const assets = join(skin, 'work/1.6.5/build/all-balloons/balloon-assets');
const character = join(skin, 'data/baselines/1.1.0-sweets-balloons/character-layer-unchanged.png');
const SWEETS = ['treble', 'donut', 'notes', 'rabbit-cookie'];

const attrs = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(match => [match[1], match[2]]));
const tags = svg => [...svg.matchAll(/<(path|ellipse)\b([^>]*?)\/>/g)].map(match => ({ tag: match[1], ...attrs(match[2]) }));
const one = (list, test, what, id) => {
  const found = list.filter(test);
  if (found.length !== 1) throw new Error(`${id}: expected one ${what}, found ${found.length}`);
  return found[0];
};

// Reads a sweet's outline back out of its canonical front asset, the same data art.ts draws from.
function shape(id, svg) {
  const centre = svg.match(/translate\(500 500\) scale\(([\d.]+)\) translate\((-?[\d.]+) (-?[\d.]+)\)/);
  if (!centre) throw new Error(`${id}: no canonical centring transform`);
  const parts = tags(svg.slice(svg.indexOf('</defs>')));
  const body = one(parts, part => part.fill === 'url(#body0)', 'body', id);
  if (body['fill-rule'] !== 'evenodd') throw new Error(`${id}: expected an even-odd outline`);
  const curl = parts.filter(part => part.stroke === '#647C80');
  const highlight = one(parts, part => part.stroke === '#FFFFFF', 'highlight', id);
  const gleam = one(parts, part => part.tag === 'ellipse', 'gleam', id);
  const shade = parts.filter(part => part['stroke-opacity'] === '.36');
  const knot = one(parts, part => part['fill-opacity'] === '.35', 'knot', id);
  if (curl.length > 1 || shade.length > 1 || parts.length !== 4 + curl.length + shade.length) throw new Error(`${id}: unexpected artwork`);
  return {
    id, cx: Number(centre[2]) * -1, cy: Number(centre[3]) * -1, scale: Number(centre[1]),
    body: body.d, curl: curl[0]?.d ?? null, highlight: highlight.d,
    gleam: { cx: Number(gleam.cx), cy: Number(gleam.cy), rx: Number(gleam.rx), ry: Number(gleam.ry) },
    shade: shade[0]?.d ?? null, knot: knot.d,
  };
}

await mkdir(out, { recursive: true });
const shapes = [];
for (const id of SWEETS) shapes.push(shape(id, await readFile(join(assets, `${id}-ice-front.svg`), 'utf8')));
await writeFile(join(out, 'sweets.json'), `${JSON.stringify({ shapes }, null, 2)}\n`);

const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_PATH ? resolve(process.env.SHARP_PATH) : 'sharp');
// About 2000px tall: sharp on the largest screens the stage reaches, a fraction of the 3240px source.
const resized = sharp(character).resize({ height: 2000 });
await resized.clone().avif({ quality: 60, effort: 6 }).toFile(join(out, 'character.avif'));
await resized.clone().webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(join(out, 'character.webp'));
console.log(`Wrote ${shapes.length} sweet balloons and the character to ${out}`);
