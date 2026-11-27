// Run after the public Web build. Compress each HTTP resource independently.
import { readFile } from 'node:fs/promises';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { runInNewContext } from 'node:vm';

const dist = new URL('../../Web/dist/', import.meta.url);
const read = path => readFile(new URL(path, dist));
const worker = await read('service-worker.js');
const self = { registration: { scope: 'https://unicode.test/' }, addEventListener() {} };
const shell = runInNewContext(worker.toString() + '\nArray.from(SHELL)', { self, URL });
const shellFiles = [...new Set(shell.map(path => path === './' ? './index.html' : path))];
const { default: routes } = await import(new URL('assets/core/hanConversionRoutes.js', dist));

async function bytes(files) {
  const total = { files: files.length, raw: 0, gzip: 0, brotli: 0 };
  for (const file of files) {
    const body = await read(file);
    total.raw += body.length;
    total.gzip += gzipSync(body, { level: 9 }).length;
    total.brotli += brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }).length;
  }
  return total;
}

function routeFiles(from, to, terms = false) {
  if (from === to) return [];
  const ids = (terms && routes.regionalTerms[`${from}>${to}`]) || [...routes.from[from], ...routes.to[to]];
  return [...new Set(ids.map(id => 'assets/core/han/' + routes.stageFiles[id]))];
}

const dictionaryFiles = Object.values(routes.stageFiles).map(file => 'assets/core/han/' + file);
const cnTw = routeFiles('cn', 'tw');
const cnTwTerms = routeFiles('cn', 'tw', true);
console.log(JSON.stringify({
  shell: await bytes(shellFiles),
  dictionariesInShell: shellFiles.filter(file => dictionaryFiles.includes(file.replace(/^\.\//, ''))),
  allDictionaries: await bytes(dictionaryFiles),
  cnToTw: await bytes(cnTw),
  jpToKr: await bytes(routeFiles('jp', 'kr')),
  enableTermsAfterCnToTw: await bytes(cnTwTerms.filter(file => !cnTw.includes(file))),
}, null, 2));
