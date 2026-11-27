import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

// tsc leaves old output behind when a test source is renamed or removed.
const tests = readdirSync('tests')
  .filter(name => name.endsWith('.test.ts'))
  .map(name => join('.test-dist', 'tests', name.replace(/\.ts$/, '.js')));
if (!tests.length) throw new Error('No Web test files found.');
const result = spawnSync(process.execPath, ['--test', ...tests], {stdio: 'inherit'});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
