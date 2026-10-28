import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

// Temporary corpus, compiler caches and executables stay outside the source tree.
const folder = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(folder, '../..');
const scratch = await mkdtemp(path.join(tmpdir(), 'unicode-ime-core-cross-parity-'));
const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, ...options });
  if (result.status !== 0) throw new Error(`${command} failed (${result.status}): ${result.stderr || result.stdout}`);
  return result.stdout;
};
await writeFile(path.join(scratch, 'package.json'), '{"type":"module"}\n');
run(path.join(root, 'Web/node_modules/.bin/tsc'), ['--project', 'Web/tsconfig.json', '--outDir', path.join(scratch, 'web')]);
const width = await import(pathToFileURL(path.join(scratch, 'web/core/width.js')));
const styles = await import(pathToFileURL(path.join(scratch, 'web/core/textStyles.js')));
const tag = await import(pathToFileURL(path.join(scratch, 'web/core/tag.js')));
const operations = ['halfwidth', 'fullwidth', 'hiragana', 'katakana', 'tag'];
const bmp = Array.from({ length: 0x10000 }, (_, value) => value).filter(value => value < 0xd800 || value > 0xdfff).map(value => String.fromCodePoint(value));
const supplementary = [0x1b132, 0x1b150, 0x1b151, 0x1b152, 0x1b155, 0x1b164, 0x1b165, 0x1b166].map(value => String.fromCodePoint(value));
const kana = [...Array.from({ length: 0x30fe - 0x3041 + 1 }, (_, index) => String.fromCodePoint(index + 0x3041)), ...Array.from({ length: 0xff9f - 0xff61 + 1 }, (_, index) => String.fromCodePoint(index + 0xff61)), 'A', '漢', '😀', ...supplementary];
const marks = ['゙', '゚', '゛', '゜', 'ﾞ', 'ﾟ'];
const mixed = ['ＡＢＣ　１２３！～￥ ガ ガ ｶﾞ パ ヴ ヷ。「テスト」・ー ㄱ ←', 'A👩🏽‍💻é漢', 'ﾞﾟ Aﾞ かﾟ', 'カタカナ ひらがな ﾊﾟ', 'ヷヸヹヺ', 'A~ é', '', '\n\t ', '🇯🇵👨‍👩‍👧‍👦1️⃣é'];
const groups = [
  { id: 'bmp-single-scalars', inputs: bmp, operations },
  { id: 'supplementary-small-kana', inputs: supplementary, operations },
  { id: 'kana-voicing-context', inputs: kana.flatMap(letter => marks.map(mark => letter + mark)), operations },
  { id: 'mixed-text', inputs: mixed, operations: [...operations, ...styles.HOST_STYLE_ORDER] },
  { id: 'printable-ascii', inputs: [Array.from({ length: 95 }, (_, value) => String.fromCodePoint(value + 0x20)).join('')], operations: styles.HOST_STYLE_ORDER },
];
await writeFile(path.join(scratch, 'fixture.json'), JSON.stringify({ groups }));
const sourceDir = path.join(root, 'Packages/UnicodeCore/Sources/UnicodeCore');
const swiftFiles = (await readdir(sourceDir)).filter(name => name.endsWith('.swift')).sort().map(name => path.join(sourceDir, name));
run('swiftc', ['-module-cache-path', path.join(scratch, 'modules'), ...swiftFiles, path.join(folder, 'core-parity-runner.swift'), '-o', path.join(scratch, 'probe')]);
const actual = JSON.parse(run(path.join(scratch, 'probe'), [path.join(scratch, 'fixture.json')]));
const convert = (input, operation) => {
  switch (operation) {
    case 'halfwidth': return width.toHalfwidth(input);
    case 'fullwidth': return width.toFullwidth(input);
    case 'hiragana': return width.toHiragana(input);
    case 'katakana': return width.toKatakana(input);
    case 'tag': return tag.toTagCharacters(input);
    default: return styles.transformTextStyle(input, operation);
  }
};
const expected = groups.flatMap(group => group.operations.map(operation => {
  const digest = createHash('sha256');
  for (const input of group.inputs) {
    const output = Buffer.from(convert(input, operation), 'utf8');
    const length = Buffer.alloc(4);
    length.writeUInt32LE(output.length);
    digest.update(length).update(output);
  }
  return { group: group.id, operation, count: group.inputs.length, sha256: digest.digest('hex') };
}));
const results = expected.map((value, index) => ({ ...value, swiftSHA256: actual[index]?.sha256, matches: actual[index]?.group === value.group && actual[index]?.operation === value.operation && actual[index]?.count === value.count && actual[index]?.sha256 === value.sha256 }));
const trackedSources = [...swiftFiles, ...['width.ts', 'tag.ts', 'textStyles.ts', 'unicode.ts'].map(name => path.join(root, 'Web/src/core', name))];
const sourceHashes = {};
for (const name of trackedSources) sourceHashes[path.relative(root, name)] = createHash('sha256').update(await readFile(name)).digest('hex');
const summary = {
  webBaseline: '6272fd1',
  generatedAt: new Date().toISOString(),
  command: 'node data/platform-parity-2026-10-28/core-cross-parity.mjs',
  swiftVersion: run('swiftc', ['--version']).trim(), nodeVersion: process.version,
  digestFormat: 'SHA256 over each UTF-8 output, prefixed by its UInt32 little-endian byte length; order follows the generated fixture',
  comparisons: results.reduce((sum, value) => sum + value.count, 0),
  allMatched: results.length === actual.length && results.every(value => value.matches),
  coverage: groups.map(group => ({ group: group.id, inputs: group.inputs.length, operations: group.operations.length })),
  results, sourceHashes,
};
await writeFile(path.join(folder, 'core-cross-parity.json'), JSON.stringify(summary, null, 2) + '\n');
process.stdout.write(JSON.stringify({ comparisons: summary.comparisons, groups: results.length, allMatched: summary.allMatched }) + '\n');
if (!summary.allMatched) process.exitCode = 1;
