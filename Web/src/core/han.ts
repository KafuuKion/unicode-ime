import data from './hanConversionRoutes.js';

export type HanRegion = 'cn' | 'tw' | 'hk' | 'jp' | 'kr';

interface PhraseNode {
  children: Map<string, PhraseNode>;
  replacement?: string;
}

interface Stage {
  characters: Map<string, string>;
  phrases: PhraseNode;
}

type DictionaryEntries = readonly (readonly [string, string])[];

interface LoadedDictionary {
  entries: DictionaryEntries;
  saved: boolean;
}

const stages = new Map<string, Stage>();
const pendingRestores = new Map<string, Promise<void>>();
const pendingDictionaries = new Map<string, Promise<LoadedDictionary>>();
const cacheName = `unicode-ime-han:${encodeURIComponent(new URL('../../', import.meta.url).href)}`;
let pendingDownload: Promise<void> | undefined;
let downloadFailures: Map<string, unknown> | undefined;

function buildStage(entries: DictionaryEntries): Stage {
  const stage: Stage = {characters: new Map(), phrases: {children: new Map()}};
  for (const [key, replacement] of entries) {
    const scalars = Array.from(key);
    if (scalars.length === 1) {
      stage.characters.set(key, replacement);
      continue;
    }
    let node = stage.phrases;
    for (const scalar of scalars) {
      let child = node.children.get(scalar);
      if (!child) {
        child = {children: new Map()};
        node.children.set(scalar, child);
      }
      node = child;
    }
    node.replacement = replacement;
  }
  return stage;
}

function dictionaryURL(id: string): URL {
  const filename = data.stageFiles[id];
  if (!filename) throw new Error(`Missing Han conversion stage ${id}`);
  return new URL(`./han/${filename}`, import.meta.url);
}

function restoreStage(id: string): Promise<void> {
  if (stages.has(id)) return Promise.resolve();
  const pending = pendingRestores.get(id);
  if (pending) return pending;
  const request = restoreCachedStage(id).finally(() => pendingRestores.delete(id));
  pendingRestores.set(id, request);
  return request;
}

async function restoreCachedStage(id: string): Promise<void> {
  try {
    const cached = await globalThis.caches?.match(dictionaryURL(id), {cacheName});
    if (!cached || stages.has(id)) return;
    const entries = await readDictionary(cached, id);
    if (!stages.has(id)) stages.set(id, buildStage(entries));
  } catch {
    // Cache-only restoration treats missing, inaccessible and damaged stages alike.
  }
}

async function fetchDictionary(id: string, cache?: Cache): Promise<LoadedDictionary> {
  const url = dictionaryURL(id);
  const storage = cache ?? await openDictionaryCache();
  const cached = await storage?.match(url).catch(() => undefined);
  if (cached) {
    try {
      return {entries: await readDictionary(cached, id), saved: true};
    } catch {
      // A stale or damaged cache entry cannot prevent a download retry.
      await storage?.delete(url).catch(() => undefined);
    }
  }

  const response = await fetch(url, {cache: 'no-cache'});
  const copy = storage ? response.clone() : undefined;
  const entries = await readDictionary(response, id);
  if (storage && copy) {
    try {
      await storage.put(url, copy);
      return {entries, saved: true};
    } catch {
      // A single conversion can use validated data even when offline storage is unavailable.
    }
  }
  return {entries, saved: false};
}

async function openDictionaryCache(): Promise<Cache | undefined> {
  try {
    return await globalThis.caches?.open(cacheName);
  } catch {
    return undefined;
  }
}

async function readDictionary(response: Response, id: string): Promise<DictionaryEntries> {
  if (!response.ok) throw new Error(`Could not load Han conversion stage ${id} (${response.status})`);
  const entries: unknown = await response.json();
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('Invalid Han conversion data');
  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length !== 2
        || typeof entry[0] !== 'string' || entry[0].length === 0 || typeof entry[1] !== 'string') {
      throw new Error('Invalid Han conversion entry');
    }
  }
  return entries as DictionaryEntries;
}

function loadDictionary(id: string, cache?: Cache): Promise<LoadedDictionary> {
  const pending = pendingDictionaries.get(id);
  if (pending) return pending;
  const request = fetchDictionary(id, cache).then(dictionary => {
    if (dictionary.saved) downloadFailures?.delete(id);
    else downloadFailures?.set(id, new Error(`Could not save Han dictionary ${id}`));
    return dictionary;
  }, error => {
    downloadFailures?.set(id, error);
    throw error;
  }).finally(() => pendingDictionaries.delete(id));
  pendingDictionaries.set(id, request);
  return request;
}

async function prepareStage(id: string): Promise<void> {
  if (stages.has(id)) return;
  const {entries} = await loadDictionary(id);
  if (!stages.has(id)) stages.set(id, buildStage(entries));
}

async function saveAllDictionaries(failedStages: Map<string, unknown>): Promise<void> {
  const storage = await openDictionaryCache();
  if (!storage) throw new Error('Offline storage for Han dictionaries is unavailable');

  const stageIDs = Object.keys(data.stageFiles);
  // Bound the number of dictionary responses and decoded arrays alive at once.
  const batchSize = 4;
  for (let start = 0; start < stageIDs.length; start += batchSize) {
    const batch = stageIDs.slice(start, start + batchSize);
    await Promise.allSettled(batch.map(async id => {
      // Reuse failures from a direction request that finished before this batch reached its stage.
      if (failedStages.has(id) && !pendingDictionaries.has(id)) return;
      await loadDictionary(id, storage);
    }));
  }

  if (failedStages.size > 0) {
    throw new AggregateError(failedStages.values(), 'Could not save all Han dictionaries for offline use');
  }
}

export function downloadAllHanDictionaries(): Promise<void> {
  if (pendingDownload) return pendingDownload;
  downloadFailures = new Map();
  pendingDownload = saveAllDictionaries(downloadFailures).finally(() => {
    pendingDownload = undefined;
    downloadFailures = undefined;
  });
  return pendingDownload;
}

function isVariationSelector(scalar: string | undefined): boolean {
  const value = scalar?.codePointAt(0) ?? 0;
  return (value >= 0x180B && value <= 0x180D) || value === 0x180F
    || (value >= 0xFE00 && value <= 0xFE0F) || (value >= 0xE0100 && value <= 0xE01EF);
}

function applyStage(input: string, stage: Stage): string {
  const scalars = Array.from(input);
  const output: string[] = [];
  for (let index = 0; index < scalars.length;) {
    const scalar = scalars[index]!;
    // Preserve the base of every variation sequence, including within a phrase.
    if (isVariationSelector(scalars[index + 1])) {
      output.push(scalar);
      index += 1;
      continue;
    }

    let replacement = stage.characters.get(scalar) ?? scalar;
    let end = index + 1;
    let node = stage.phrases.children.get(scalar);
    for (let next = index + 1; node && next < scalars.length; next += 1) {
      if (isVariationSelector(scalars[next + 1])) break;
      node = node.children.get(scalars[next]!);
      if (node?.replacement !== undefined) {
        replacement = node.replacement;
        end = next + 1;
      }
    }

    output.push(replacement);
    index = end;
  }
  return output.join('');
}

export function supportsRegionalTerms(from: HanRegion, to: HanRegion): boolean {
  return from !== to && Object.hasOwn(data.regionalTerms, `${from}>${to}`);
}

function routeFor(from: HanRegion, to: HanRegion, regionalTerms: boolean): readonly string[] {
  if (from === to) return [];
  const regionalStages = regionalTerms ? data.regionalTerms[`${from}>${to}`] : undefined;
  return regionalStages ?? [...data.from[from], ...data.to[to]];
}

export function isHanReady(from: HanRegion, to: HanRegion, regionalTerms = false): boolean {
  return routeFor(from, to, regionalTerms).every(id => stages.has(id));
}

export async function restoreHanConversion(from: HanRegion, to: HanRegion, regionalTerms = false): Promise<boolean> {
  const route = routeFor(from, to, regionalTerms);
  if (route.every(id => stages.has(id))) return true;
  await Promise.all(route.map(restoreStage));
  return route.every(id => stages.has(id));
}

export async function prepareHanConversion(from: HanRegion, to: HanRegion, regionalTerms = false): Promise<void> {
  await Promise.all(routeFor(from, to, regionalTerms).map(prepareStage));
}

export function convertHan(input: string, from: HanRegion, to: HanRegion, regionalTerms = false): string {
  if (!input) return input;
  return routeFor(from, to, regionalTerms).reduce((result, id) => {
    const stage = stages.get(id);
    if (!stage) throw new Error(`Han conversion stage ${id} has not been loaded`);
    return applyStage(result, stage);
  }, input);
}
