import test from 'node:test';
import assert from 'node:assert/strict';
import { ArtError, MAX_GLYPHS, characterSet, convert, type ArtSettings } from '../src/art/engine.js';
import { artBackground, initial, sets } from '../src/art/controls.js';
import { automaticRows, densityLookup, mapPixels } from '../src/art/processing.js';

const defaults: ArtSettings = {
  columns: 1, rows: null, font: 'monospace', characters: ' @', extra: '', exclude: '',
  exposure: 0, gamma: 1, contrast: 0, highlights: 0, shadows: 0, edges: 0,
  invert: false, color: false, background: 'dark',
};

const lookup = densityLookup(Array.from({ length: 101 }, (_, index) => index / 100))!;

test('initial and reset values reproduce the tuned classic ASCII sample with adaptive rows', () => {
  const v = initial();
  assert.deepEqual([v.columns, v.lock, v.font, v.preset, sets[v.preset], v.extra, v.exclude],
    [96, true, 'mono', 'simple', ' .:-=+*#%@', '', '']);
  assert.deepEqual([v.color, v.invert, v.exposure, v.contrast, v.gamma, v.highlights, v.shadows, v.edges],
    [true, false, 0, 10, 0.8, 0, 0, 0]);
  assert.equal(automaticRows(255, 255, v.columns, 21, 39), 52);
  assert.equal(automaticRows(940, 820, v.columns, 21, 39), 45);
});

test('art follows browser light and dark preferences until a manual choice, and follows again after reset', () => {
  const v = initial();
  assert.equal(artBackground(v.background, false), 'light');
  assert.equal(artBackground(v.background, true), 'dark');
  v.background = 'light';
  assert.equal(artBackground(v.background, true), 'light');
  v.background = 'dark';
  assert.equal(artBackground(v.background, false), 'dark');
  assert.equal(artBackground(initial().background, false), 'light');
});

function pixels(values: number[], settings: Partial<ArtSettings> = {}) {
  return mapPixels(new Uint8ClampedArray(values), values.length / 4, 1, { ...defaults, ...settings }, lookup,
    new AbortController().signal);
}

function gray(...levels: number[]): number[] {
  return levels.flatMap(level => [level, level, level, 255]);
}

test('character sets deduplicate graphemes, preserve their first spelling, and give exclusions priority', () => {
  const family = '👩‍👩‍👦';
  const decomposed = 'e\u0301';
  assert.deepEqual(characterSet(` ${decomposed}🇨🇳${family}字\n\t\u0000\u2028\u2066`, `é字${family} 🇨🇳β`, '字🇨🇳'),
    [' ', decomposed, family, 'β']);
  assert.deepEqual(characterSet(decomposed, 'é', 'é'), []);
  assert.deepEqual(characterSet(' ', '\u0301', ''), [' ', '\u0301']);
});

test('automatic rows match the image and measured glyph cell aspect ratio', () => {
  assert.equal(automaticRows(1000, 500, 120, 20, 40), 30);
  assert.equal(automaticRows(1000, 500, 120, 40, 40), 60);
  assert.equal(automaticRows(1000, 1, 1, 20, 40), 1);
  assert.equal(automaticRows(100, 300, 320, 20, 40), 480);
});

test('density lookup uses measured order, preserves indices, and reports identical coverage', () => {
  const table = densityLookup([0.45, 0.1, 0.2, 0.1])!;
  assert.equal(table[0], 1);
  assert.equal(table[512], 2);
  assert.equal(table[2048], 0);
  assert.equal(densityLookup([0.1, 0.1]), null);
});

test('black and white backgrounds set density polarity independently of invert', async () => {
  const input = gray(0, 128, 255);
  const dark = await pixels(input);
  assert.deepEqual([...dark.indices], [0, 50, 100]);
  assert.equal(dark.colors, null);
  assert.deepEqual([...(await pixels(input, { background: 'light' })).indices], [100, 50, 0]);
  assert.deepEqual([...(await pixels(input, { invert: true })).indices], [100, 50, 0]);
  assert.deepEqual([...(await pixels(input, { background: 'light', invert: true })).indices], [0, 50, 100]);
});

test('transparent pixels carry the background and opacity scales contrast to the background', async () => {
  const input = [0, 0, 0, 0, 255, 255, 255, 128, 0, 0, 0, 128];
  assert.deepEqual([...(await pixels(input)).indices], [0, 50, 0]);
  assert.deepEqual([...(await pixels(input, { background: 'light' })).indices], [0, 0, 50]);
  assert.deepEqual([...(await pixels(input, { invert: true, contrast: 100 })).indices], [0, 0, 50]);
});

test('exposure and gamma lift the curve, contrast steepens it, and shadow and highlight controls are localized', async () => {
  const input = gray(64, 192);
  const exposure = (await pixels(input, { exposure: 1 })).indices;
  assert.deepEqual([...exposure], [50, 100]);
  assert.deepEqual([...(await pixels(input, { gamma: 2 })).indices], [50, 87]);
  assert.deepEqual([...(await pixels(input, { contrast: 50 })).indices], [0, 100]);
  const shadows = (await pixels(input, { shadows: 100 })).indices;
  const highlights = (await pixels(input, { highlights: 100 })).indices;
  assert.ok(shadows[0]! - 25 > shadows[1]! - 75);
  assert.ok(highlights[1]! - 75 > highlights[0]! - 25);
  const lowered = (await pixels(input, { shadows: -100, highlights: -100 })).indices;
  assert.ok(lowered[0]! < 25 && lowered[1]! < 75);
});

test('Sobel strengthens boundaries in proportion to the control and leaves solid fields intact', async () => {
  const input = gray(0, 0, 128, 128);
  assert.deepEqual([...(await pixels(input, { edges: 0 })).indices], [0, 0, 50, 50]);
  assert.deepEqual([...(await pixels(input, { edges: 50 })).indices], [0, 25, 63, 50]);
  assert.deepEqual([...(await pixels(input, { edges: 100 })).indices], [0, 50, 75, 50]);
  assert.deepEqual([...(await pixels(gray(128), { edges: 100 })).indices], [50]);
});

test('colored glyphs retain a visible saturated hue and grayscale retains the foreground color', async () => {
  const dark = await pixels([0, 0, 255, 255, 128, 128, 128, 255], { color: true });
  assert.ok(dark.colors);
  assert.equal(dark.colors[2], 255);
  assert.ok(dark.colors[0]! > 40 && dark.colors[0]! < 100);
  assert.deepEqual([...dark.colors.slice(3)], [255, 255, 255]);
  assert.ok(dark.indices[0]! > 10);
  const light = await pixels([255, 255, 0, 255, 128, 128, 128, 255], { color: true, background: 'light' });
  assert.ok(light.colors);
  assert.equal(light.colors[2], 0);
  assert.ok(light.colors[0]! > 155 && light.colors[0]! < 215);
  assert.deepEqual([...light.colors.slice(3)], [0, 0, 0]);
  assert.ok(light.indices[0]! > 10);
});

test('conversion validates character count and honors a pre-aborted signal before canvas work', async () => {
  const unused = {} as HTMLCanvasElement;
  const signal = new AbortController().signal;
  await assert.rejects(convert(unused, { ...defaults, characters: '\t ' }, signal), /^ArtError: few$/);
  const excessive = Array.from({ length: MAX_GLYPHS + 1 }, (_, index) => String.fromCodePoint(0x4e00 + index)).join('');
  await assert.rejects(convert(unused, { ...defaults, characters: excessive }, signal), /^ArtError: many$/);

  const canceled = new AbortController();
  canceled.abort();
  await assert.rejects(convert(unused, defaults, canceled.signal), /^AbortError:/);
  assert.equal(new ArtError('tall', 480).requiredRows, 480);
});
