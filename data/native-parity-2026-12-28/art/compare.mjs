import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { densityLookup, mapPixels } from '../../../Web/src/art/processing.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const here = 'data/native-parity-2026-12-28/art';
const work = mkdtempSync(join(tmpdir(), 'unicode-ime-art-'));
const binary = join(work, 'compare');
const sources = readdirSync(join(root, 'Unicode IME'))
  .filter(name => /^ArtEngine.*\.swift$/.test(name)).sort().map(name => 'Unicode IME/' + name);
const run = (file, args, input) => execFileSync(file, args, { cwd: root, encoding: 'utf8', input });
const digest = data => createHash('sha256').update(data).digest('hex');

run('xcrun', ['swiftc', '-swift-version', '5', '-default-isolation', 'MainActor', '-parse-as-library',
  '-module-cache-path', join(work, 'modules'), '-whole-module-optimization',
  ...sources, here + '/Compare.swift', '-o', binary]);

const columns = 37, rows = 19;
const coverage = [0.1, 0.79, 0, 0.313, 0.42, 0.42, 0.82, 1, 0.45, 0.11];
const pixels = Array.from({ length: columns * rows * 4 }, (_, i) =>
  (i * 193 + Math.floor(i / 5) * 31 + Math.floor(i / 7) * 17) % 256);
const runs = Array.from({ length: 24 }, (_, j) => ({
  exposure: ((j * 3) % 41 - 20) / 10,
  contrast: (j * 19) % 201 - 100,
  gamma: ((j * 7) % 55) * 0.05 + 0.3,
  shadows: (j * 11) % 201 - 100,
  highlights: (j * 29) % 201 - 100,
  edges: (j * 17) % 101,
  invert: j % 2 === 0, color: j % 3 !== 0, background: j % 4 < 2 ? 'dark' : 'light',
}));

const fixture = JSON.stringify({ columns, rows, coverage, pixels, runs });
const swift = JSON.parse(run(binary, [], fixture));
if (swift.length !== runs.length) throw new Error('Unexpected result count');
const lookup = densityLookup(coverage);
const compared = { indices: 0, colors: 0 };
const differences = { indices: 0, colors: 0 };
const examples = [];
for (const [i, settings] of runs.entries()) {
  const web = await mapPixels(Uint8ClampedArray.from(pixels), columns, rows, settings,
    lookup, new AbortController().signal);
  for (const key of ['indices', 'colors']) {
    const expected = web[key] ?? [];
    const actual = swift[i][key];
    if (expected.length !== actual.length) throw new Error('Unexpected ' + key + ' length in run ' + i);
    compared[key] += expected.length;
    for (const [j, value] of expected.entries()) {
      if (value === actual[j]) continue;
      differences[key]++;
      if (examples.length < 5) examples.push({ run: i, key, offset: j, web: value, swift: actual[j] });
    }
  }
}
const files = ['Web/src/art/processing.ts', ...sources, here + '/Compare.swift', here + '/compare.mjs'];
console.log(JSON.stringify({
  node: process.version, swift: run('xcrun', ['swiftc', '--version']).trim().split('\n'),
  columns, rows, runs: runs.length, colorRuns: runs.filter(run => run.color).length,
  compared, differences, examples,
  fixtureSHA256: digest(fixture),
  sourceSHA256: Object.fromEntries(files.map(file => [file, digest(readFileSync(join(root, file)))])),
}, null, 2));
if (differences.indices || differences.colors) process.exitCode = 1;
