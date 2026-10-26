import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Runs public/service-worker.js against stand-ins for the worker globals, filled in the way the build fills it.
const SCOPE = 'https://unicode.test/ime/';
const PREFIX = `unicode-ime-shell:${encodeURIComponent(SCOPE)}:`;
const DESIGN = ['./assets/designs/snowMiku/character.avif', './assets/designs/snowMiku/character.webp',
  './assets/designs/snowMiku/scenery.css', './assets/designs/snowMiku/scenery.js'];
const at = (file: string): string => new URL(file, SCOPE).href;

interface Sent { readonly url: string; readonly cache: string }
type Handler = (event: { request?: { url: string; method: string; mode: string }; waitUntil(promise: Promise<unknown>): void; respondWith?(promise: Promise<unknown>): void }) => void;

function worker(held: readonly string[]) {
  const stores = new Map<string, Map<string, unknown>>([[`${PREFIX}__BUILD_VERSION__`, new Map()], [`${PREFIX}old`, new Map(held.map(file => [at(file), 'old']))]]);
  const added: Sent[] = [], fetched: { url: string; init: unknown }[] = [], listeners = new Map<string, Handler>();
  class Request { readonly url: string; readonly cache: string; constructor(url: string, init?: { cache?: string }) { this.url = at(url); this.cache = init?.cache ?? 'default'; } }
  const open = async (name: string) => {
    const entries = stores.get(name) ?? new Map<string, unknown>();
    stores.set(name, entries);
    return {
      async match(request: string | { url: string }) { return entries.get(typeof request === 'string' ? at(request) : request.url); },
      async put(request: { url: string }, value: unknown) { entries.set(request.url, value); },
      async addAll(requests: readonly (string | Request)[]) {
        for (const request of requests) {
          const sent = typeof request === 'string' ? { url: at(request), cache: 'default' } : { url: request.url, cache: request.cache };
          added.push(sent);
          entries.set(sent.url, 'network');
        }
      },
    };
  };
  const caches = { keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name), open };
  const fetch = async (request: { url: string }, init?: unknown) => { fetched.push({ url: request.url, init }); return { ok: true, clone() { return this; } }; };
  const self = { registration: { scope: SCOPE }, location: { origin: 'https://unicode.test' }, addEventListener(name: string, handler: Handler) { listeners.set(name, handler); } };
  const source = readFileSync(new URL('../../public/service-worker.js', import.meta.url), 'utf8')
    .replace('/* __DESIGN_ASSETS__ */{}', JSON.stringify({ snowMiku: DESIGN }));
  new Function('self', 'caches', 'fetch', 'Request', source)(self, caches, fetch, Request);
  const dispatch = async (name: string, request?: { url: string; method: string; mode: string }): Promise<void> => {
    const pending: Promise<unknown>[] = [];
    listeners.get(name)?.({ ...(request ? { request } : {}), waitUntil(promise) { pending.push(promise); }, respondWith(promise) { pending.push(promise); } });
    await Promise.all(pending);
  };
  return { added, fetched, dispatch };
}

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
