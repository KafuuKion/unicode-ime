import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Runs public/service-worker.js against stand-ins for the worker globals, filled in the way the build fills it.
const SCOPE = 'https://unicode.test/ime/';
const PREFIX = `unicode-ime-shell:${encodeURIComponent(SCOPE)}:`;
const HAN_CACHE = `unicode-ime-han:${encodeURIComponent(SCOPE)}`;
const KAOMOJI = ['./assets/kaomoji/page.js', './assets/kaomoji/library.json', './assets/kaomoji/library.css'];
const NOTICE = './assets/kaomoji/NOTICE.txt';
const TYPESETTING = ['./assets/typesetting/page.js', './assets/typesetting/page.css', './assets/typesetting/layout.js'];
const CHOYEN = ['./assets/choyen/page.js', './assets/choyen/renderer.js', './assets/choyen/page.css',
  './assets/choyen/hoshii.png', './assets/choyen/notobk-subset.otf', './assets/choyen/notoserifbk-subset.otf'];
const ART = ['./assets/art/page.js', './assets/art/engine.js', './assets/art/art.css', './assets/art/sample.avif'];
const DESIGN = ['./assets/designs/snowMiku/character.avif', './assets/designs/snowMiku/character.webp',
  './assets/designs/snowMiku/scenery.css', './assets/designs/snowMiku/scenery.js'];
const HAN = ['./assets/core/han/cjkCompatibility-1111111111111111.json',
  './assets/core/han/cnToTraditional-2222222222222222.json'];
const at = (file: string): string => new URL(file, SCOPE).href;

interface Sent { readonly url: string; readonly cache: string }
type Handler = (event: { request?: { url: string; method: string; mode: string }; waitUntil(promise: Promise<unknown>): void; respondWith?(promise: Promise<unknown>): void }) => void;

function worker(held: readonly string[], heldHan: readonly string[] = []) {
  const stores = new Map<string, Map<string, unknown>>([[`${PREFIX}__BUILD_VERSION__`, new Map()], [`${PREFIX}old`, new Map(held.map(file => [at(file), 'old']))]]);
  if (heldHan.length) stores.set(HAN_CACHE, new Map(heldHan.map(file => [at(file), 'cached dictionary'])));
  const added: Sent[] = [], fetched: { url: string; init: unknown }[] = [], listeners = new Map<string, Handler>();
  class Request { readonly url: string; readonly cache: string; constructor(url: string, init?: { cache?: string }) { this.url = at(url); this.cache = init?.cache ?? 'default'; } }
  const open = async (name: string) => {
    const entries = stores.get(name) ?? new Map<string, unknown>();
    stores.set(name, entries);
    return {
      async match(request: string | { url: string }) { return entries.get(typeof request === 'string' ? at(request) : request.url); },
      async put(request: { url: string }, value: unknown) { entries.set(request.url, value); },
      async keys() { return [...entries.keys()].map(url => ({ url })); },
      async delete(request: { url: string }) { return entries.delete(request.url); },
      async addAll(requests: readonly (string | Request)[]) {
        for (const request of requests) {
          const sent = typeof request === 'string' ? { url: at(request), cache: 'default' } : { url: request.url, cache: request.cache };
          added.push(sent);
          entries.set(sent.url, 'network');
        }
      },
    };
  };
  const caches = {
    keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name), has: async (name: string) => stores.has(name), open,
    async match(request: { url: string }, options: { cacheName: string }) { return stores.get(options.cacheName)?.get(request.url); },
  };
  let online = true;
  const fetch = async (request: { url: string }, init?: unknown) => {
    fetched.push({ url: request.url, init });
    if (!online) throw new Error('offline');
    return { ok: true, clone() { return this; } };
  };
  const self = { registration: { scope: SCOPE }, location: { origin: 'https://unicode.test' }, clients: { claim: async () => {} }, addEventListener(name: string, handler: Handler) { listeners.set(name, handler); } };
  const source = readFileSync(new URL('../../public/service-worker.js', import.meta.url), 'utf8')
    .replace('/* __SHELL_ASSETS__ */[]', JSON.stringify(['./OpenCC-LICENSE.txt', NOTICE, './assets/main.js', './assets/core/hanConversionRoutes.js']))
    .replace('/* __DESIGN_ASSETS__ */{}', JSON.stringify({ snowMiku: DESIGN }))
    .replace('/* __KAOMOJI_FILES__ */[]', JSON.stringify(KAOMOJI))
    .replace('/* __TYPESETTING_FILES__ */[]', JSON.stringify(TYPESETTING))
    .replace('/* __CHOYEN_FILES__ */[]', JSON.stringify(CHOYEN))
    .replace('/* __ART_FILES__ */[]', JSON.stringify(ART))
    .replace('/* __HAN_FILES__ */[]', JSON.stringify(HAN));
  new Function('self', 'caches', 'fetch', 'Request', source)(self, caches, fetch, Request);
  const dispatch = async (name: string, request?: { url: string; method: string; mode: string }): Promise<unknown> => {
    const pending: Promise<unknown>[] = [];
    listeners.get(name)?.({ ...(request ? { request } : {}), waitUntil(promise) { pending.push(promise); }, respondWith(promise) { pending.push(promise); } });
    const [response] = await Promise.all(pending);
    return response;
  };
  return { added, fetched, dispatch, stores, setOnline(value: boolean) { online = value; } };
}

test('character art loads on demand, stays offline, and upgrades independently of kaomoji', async () => {
  const fresh = worker([KAOMOJI[0]!]);
  await fresh.dispatch('install');
  assert.ok(!fresh.added.some(file => file.url.includes('/art/')));
  for (const file of ART) await fresh.dispatch('fetch', { url: at(file), method: 'GET', mode: 'cors' });
  fresh.setOnline(false);
  for (const file of ART) await fresh.dispatch('fetch', { url: at(file), method: 'GET', mode: 'cors' });
  assert.equal(fresh.fetched.length, ART.length);
  const update = worker(ART);
  await update.dispatch('install');
  assert.deepEqual(update.added.filter(file => file.url.includes('/art/')).map(file => file.url), ART.map(at));
  assert.ok(!update.added.some(file => file.url.endsWith('/library.json')));
});

test('kaomoji is optional at install and carried across upgrades only after use', async () => {
  const fresh = worker([NOTICE]);
  await fresh.dispatch('install');
  assert.deepEqual(fresh.added.filter(item => item.url.includes('/kaomoji/')).map(item => item.url), [at(NOTICE)]);
  fresh.setOnline(false);
  for (const path of [NOTICE, './OpenCC-LICENSE.txt']) {
    await fresh.dispatch('fetch', { url: at(path), method: 'GET', mode: 'navigate' });
  }
  assert.equal(fresh.fetched.length, 0);
  fresh.setOnline(true);
  const url = at(KAOMOJI[1]!);
  await fresh.dispatch('fetch', { url, method: 'GET', mode: 'cors' });
  fresh.setOnline(false);
  await fresh.dispatch('fetch', { url, method: 'GET', mode: 'cors' });
  assert.equal(fresh.fetched.length, 1);
  const update = worker([KAOMOJI[1]!]);
  await update.dispatch('install');
  assert.deepEqual(update.added.filter(item => item.url.includes('/kaomoji/')).map(item => item.url), [NOTICE, ...KAOMOJI].map(at));
});

test('an update asks the server again for everything it caches, never taking the HTTP cache\'s copy', async () => {
  const { added, dispatch } = worker(['./assets/designs/snowMiku/scenery.css', './assets/designs/snowMiku/character.webp']);
  await dispatch('install');
  assert.ok(added.some(sent => sent.url === at('./index.html')));
  assert.deepEqual(added.filter(sent => sent.cache !== 'no-cache'), []);
  // The design the previous version held comes along, with only the image format this browser had fetched.
  assert.deepEqual(added.filter(sent => sent.url.includes('/designs/')).map(sent => sent.url),
    ['./assets/designs/snowMiku/character.webp', './assets/designs/snowMiku/scenery.css', './assets/designs/snowMiku/scenery.js'].map(at));
});

test('a file first requested after install is fetched with revalidation too, a navigation as it came', async () => {
  const { fetched, dispatch } = worker([]);
  await dispatch('fetch', { url: at('./assets/designs/snowMiku/scenery.css'), method: 'GET', mode: 'cors' });
  await dispatch('fetch', { url: at('./'), method: 'GET', mode: 'navigate' });
  assert.deepEqual(fetched, [{ url: at('./assets/designs/snowMiku/scenery.css'), init: { cache: 'no-cache' } }, { url: at('./'), init: undefined }]);
});

test('install precaches Han route metadata and licenses without fetching the dictionaries', async () => {
  const { added, fetched, dispatch, stores } = worker([]);
  await dispatch('install');
  assert.ok(added.some(sent => sent.url === at('./assets/core/hanConversionRoutes.js')));
  assert.ok(added.some(sent => sent.url === at('./OpenCC-LICENSE.txt')));
  assert.deepEqual(added.filter(sent => sent.url.includes('/core/han/')), []);
  assert.deepEqual(fetched, []);
  assert.ok(!stores.has(HAN_CACHE));
});

test('an update keeps used Han stages by content hash without requesting other stages', async () => {
  const current = HAN[0]!;
  const obsolete = './assets/core/han/cjkCompatibility-0000000000000000.json';
  const { added, fetched, dispatch, stores, setOnline } = worker([], [current, obsolete]);
  await dispatch('install');
  await dispatch('activate');
  assert.deepEqual(added.filter(sent => sent.url.includes('/core/han/')), []);
  assert.deepEqual([...stores.get(HAN_CACHE)!.keys()], [at(current)]);
  setOnline(false);
  assert.equal(await dispatch('fetch', { url: at(current), method: 'GET', mode: 'cors' }), 'cached dictionary');
  assert.deepEqual(fetched, []);
});

test('an uncached Han stage retries the network without storing an unvalidated response', async () => {
  const { fetched, dispatch, stores, setOnline } = worker([]);
  const request = { url: at(HAN[1]!), method: 'GET', mode: 'cors' };
  setOnline(false);
  await assert.rejects(dispatch('fetch', request), /offline/);
  setOnline(true);
  await dispatch('fetch', request);
  assert.deepEqual(fetched, [
    { url: request.url, init: { cache: 'no-cache' } },
    { url: request.url, init: { cache: 'no-cache' } },
  ]);
  assert.ok(!stores.has(HAN_CACHE));
  assert.ok(!stores.get(`${PREFIX}__BUILD_VERSION__`)!.has(request.url));
});

test('choyen fonts and graphics load independently, survive offline use and carry across upgrades', async () => {
  const fresh = worker(ART);
  await fresh.dispatch('install');
  assert.ok(!fresh.added.some(file => file.url.includes('/choyen/')));
  for (const file of CHOYEN) await fresh.dispatch('fetch', { url: at(file), method: 'GET', mode: 'cors' });
  fresh.setOnline(false);
  for (const file of CHOYEN) await fresh.dispatch('fetch', { url: at(file), method: 'GET', mode: 'cors' });
  assert.equal(fresh.fetched.length, CHOYEN.length);
  const update = worker(CHOYEN);
  await update.dispatch('install');
  assert.deepEqual(update.added.filter(file => file.url.includes('/choyen/')).map(file => file.url), CHOYEN.map(at));
  assert.ok(!update.added.some(file => file.url.includes('/art/')));
});

test('text layout is optional and carries its modules across updates after first use', async () => {
  const fresh = worker(ART);
  await fresh.dispatch('install');
  assert.ok(!fresh.added.some(file => file.url.includes('/typesetting/')));
  const update = worker([TYPESETTING[0]!]);
  await update.dispatch('install');
  assert.deepEqual(update.added.filter(file => file.url.includes('/typesetting/')).map(file=>file.url), TYPESETTING.map(at));
  assert.ok(!update.added.some(file=>file.url.includes('/art/')));
});
