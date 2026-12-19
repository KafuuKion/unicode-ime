import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { buildKaomoji } from './kaomoji.mjs';

await buildKaomoji('.test-dist/kaomoji');

// tsc leaves old output behind when a test source is renamed or removed.
const tests = readdirSync('tests')
  .filter(name => name.endsWith('.test.ts') || name.endsWith('.test.mjs'))
  .map(name => name.endsWith('.mjs') ? join('tests', name) : join('.test-dist', 'tests', name.replace(/\.ts$/, '.js')));
if (!tests.length) throw new Error('No Web test files found.');
const result = spawnSync(process.execPath, ['--test', ...tests], {stdio: 'inherit'});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
