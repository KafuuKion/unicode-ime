import assert from 'node:assert/strict';
import test from 'node:test';
import {convertHan, prepareHanConversion, supportsRegionalTerms} from '../src/core/han.js';
import type {HanRegion} from '../src/core/han.js';
import {hanDataResponse, withHanData} from './han-fixture.js';

const country: Record<HanRegion, string> = {cn: '国', tw: '國', hk: '國', jp: '国', kr: '國'};
const regions = Object.keys(country) as HanRegion[];

test('Han dictionaries load on demand, share requests and retry a failed stage', async () => {
  const coldURL = new URL('../src/core/han.js?cold', import.meta.url);
  const han = await import(coldURL.href) as typeof import('../src/core/han.js');
  const calls: string[] = [];
  let fail = true;
  const original = globalThis.fetch;
  globalThis.fetch = async input => {
    assert.ok(input instanceof URL);
    calls.push(input.href);
    if (fail && input.pathname.includes('traditionalToTw-')) return new Response(null, {status: 503});
    return hanDataResponse(input);
  };
  try {
    assert.equal(han.isHanReady('tw', 'tw'), true);
    await han.prepareHanConversion('tw', 'tw');
    assert.equal(han.supportsRegionalTerms('cn', 'tw'), true);
    assert.equal(han.isHanReady('cn', 'tw'), false);
    assert.throws(() => han.convertHan('软件', 'cn', 'tw'), /has not been loaded/);
    assert.deepEqual(calls, []);

    const first = han.prepareHanConversion('cn', 'tw');
    const second = han.prepareHanConversion('cn', 'tw');
    assert.equal(han.isHanReady('cn', 'tw'), false);
    assert.deepEqual((await Promise.allSettled([first, second])).map(result => result.status), ['rejected', 'rejected']);
    assert.equal(new Set(calls).size, calls.length);
    assert.equal(calls.length, 3);
    assert.equal(han.isHanReady('cn', 'tw'), false);
    assert.equal(han.isHanReady('cn', 'tw', true), false);

    fail = false;
    // The large shared stage can still be finishing when the failed request settles.
    await han.prepareHanConversion('cn', 'tw');
    assert.equal(calls.length, 4);
    assert.equal(calls.filter(url => url.includes('traditionalToTw-')).length, 2);
    assert.equal(han.isHanReady('cn', 'tw'), true);
    assert.equal(han.convertHan('软件', 'cn', 'tw'), '軟件');

    await han.prepareHanConversion('cn', 'tw', true);
    assert.equal(calls.length, 5);
    assert.equal(han.isHanReady('cn', 'tw', true), true);
    assert.equal(han.convertHan('软件', 'cn', 'tw', true), '軟體');
  } finally {
    globalThis.fetch = original;
  }
});

test('Han dictionaries cache validated data for offline reuse without a service worker', async () => {
  const dictionaries = new Map<string, Response>();
  const originalCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  const originalFetch = globalThis.fetch;
  const scope = new URL('../', import.meta.url);
  const cacheName = `unicode-ime-han:${encodeURIComponent(scope.href)}`;
  let cacheOpens = 0;
  let cacheReads = 0;
  let requests = 0;
  let waitForCacheRead: Promise<void> | undefined;
  Object.defineProperty(globalThis, 'caches', {configurable: true, value: {
    match: async (url: URL, options: MultiCacheQueryOptions) => {
      assert.equal(options.cacheName, cacheName);
      cacheReads += 1;
      await waitForCacheRead;
      return dictionaries.get(url.href)?.clone();
    },
    open: async (name: string) => {
      assert.equal(name, cacheName);
      cacheOpens += 1;
      return {
        match: async (url: URL) => dictionaries.get(url.href)?.clone(),
        put: async (url: URL, response: Response) => { dictionaries.set(url.href, response); },
        delete: async (url: URL) => dictionaries.delete(url.href),
      };
    },
  }});
  globalThis.fetch = async input => {
    requests += 1;
    return hanDataResponse(input);
  };
  try {
    const online = await import(new URL('../src/core/han.js?online', import.meta.url).href) as typeof import('../src/core/han.js');
    assert.equal(await online.restoreHanConversion('jp', 'jp'), true);
    assert.equal(await online.restoreHanConversion('jp', 'kr'), false);
    assert.equal(cacheOpens, 0);
    assert.equal(requests, 0);

    // A passive cache read need not finish before the user can explicitly request the route.
    let finishCacheRead!: () => void;
    waitForCacheRead = new Promise(resolve => { finishCacheRead = resolve; });
    const restoring = online.restoreHanConversion('jp', 'kr');
    const restoringAgain = online.restoreHanConversion('jp', 'kr');
    assert.equal(cacheReads, 6);
    await online.prepareHanConversion('jp', 'kr');
    finishCacheRead();
    assert.deepEqual(await Promise.all([restoring, restoringAgain]), [true, true]);
    assert.equal(online.convertHan('国', 'jp', 'kr'), '國');
    assert.equal(dictionaries.size, 3);
    assert.equal(requests, 3);
    assert.equal(cacheOpens, 3);

    globalThis.fetch = async () => {
      requests += 1;
      throw new Error('Offline');
    };
    const offline = await import(new URL('../src/core/han.js?offline', import.meta.url).href) as typeof import('../src/core/han.js');
    assert.equal(await offline.restoreHanConversion('jp', 'kr'), true);
    assert.equal(offline.convertHan('国', 'jp', 'kr'), '國');

    const corruptURL = [...dictionaries.keys()].find(url => url.includes('traditionalToKr-'))!;
    dictionaries.set(corruptURL, new Response('[]'));
    const damaged = await import(new URL('../src/core/han.js?damaged', import.meta.url).href) as typeof import('../src/core/han.js');
    assert.equal(await damaged.restoreHanConversion('jp', 'kr'), false);
    assert.equal(requests, 3);
    assert.equal(cacheOpens, 3);
  } finally {
    if (originalCaches) Object.defineProperty(globalThis, 'caches', originalCaches);
    else Reflect.deleteProperty(globalThis, 'caches');
    globalThis.fetch = originalFetch;
  }
});

test('Downloading all Han dictionaries shares requests, retries only missing stages and restores every route offline', async () => {
  const dictionaries = new Map<string, Response>();
  const calls: string[] = [];
  const originalCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  const originalFetch = globalThis.fetch;
  let denyStorage = true;
  let failNetwork = true;
  const match = async (url: URL) => dictionaries.get(url.href)?.clone();
  Object.defineProperty(globalThis, 'caches', {configurable: true, value: {
    match,
    open: async () => ({
      match,
      put: async (url: URL, response: Response) => {
        if (denyStorage && url.pathname.includes('traditionalToKr-')) throw new Error('Storage quota');
        dictionaries.set(url.href, response);
      },
      delete: async (url: URL) => dictionaries.delete(url.href),
    }),
  }});
  globalThis.fetch = async input => {
    assert.ok(input instanceof URL);
    calls.push(input.href);
    if (failNetwork && input.pathname.includes('traditionalToTwTerms-')) return new Response(null, {status: 503});
    return hanDataResponse(input);
  };

  try {
    const han = await import(new URL('../src/core/han.js?bulk', import.meta.url).href) as typeof import('../src/core/han.js');
    await han.prepareHanConversion('cn', 'tw');
    assert.equal(calls.length, 3);

    const single = han.prepareHanConversion('jp', 'kr');
    const all = han.downloadAllHanDictionaries();
    assert.equal(han.downloadAllHanDictionaries(), all);
    await Promise.all([assert.rejects(all, /Could not save all Han dictionaries/), single]);
    assert.equal(han.convertHan('国', 'jp', 'kr'), '國');
    assert.equal(calls.length, 15);
    assert.equal(new Set(calls).size, 15);
    assert.equal(dictionaries.size, 13);

    denyStorage = false;
    failNetwork = false;
    await han.downloadAllHanDictionaries();
    assert.equal(dictionaries.size, 15);
    assert.deepEqual(calls.slice(15).map(url => new URL(url).pathname.split('/').pop()?.split('-')[0]).sort(),
      ['traditionalToKr', 'traditionalToTwTerms']);
    assert.equal(han.isHanReady('hk', 'jp'), false);

    await han.downloadAllHanDictionaries();
    assert.equal(calls.length, 17);

    globalThis.fetch = async () => {
      throw new Error('Offline');
    };
    const offline = await import(new URL('../src/core/han.js?bulk-offline', import.meta.url).href) as typeof import('../src/core/han.js');
    for (const from of regions) {
      for (const to of regions) {
        assert.equal(await offline.restoreHanConversion(from, to), true);
        assert.equal(offline.convertHan(country[from], from, to), country[to]);
        if (offline.supportsRegionalTerms(from, to)) {
          assert.equal(await offline.restoreHanConversion(from, to, true), true);
          assert.equal(offline.convertHan(country[from], from, to, true), country[to]);
        }
      }
    }
  } finally {
    if (originalCaches) Object.defineProperty(globalThis, 'caches', originalCaches);
    else Reflect.deleteProperty(globalThis, 'caches');
    globalThis.fetch = originalFetch;
  }
});

// Keep these vectors identical to HanConverterTests.swift.
test('Han conversion covers the twenty distinct region routes and same-region identity', () => withHanData(async () => {
  for (const from of regions) {
    for (const to of regions) {
      await prepareHanConversion(from, to);
      assert.equal(convertHan(country[from], from, to), country[to], `${from}>${to}`);
    }
    assert.equal(convertHan('国國 software 한글', from, from, true), '国國 software 한글');
  }
  assert.equal(convertHan('', 'cn', 'jp'), '');
}));

test('Han conversion disambiguates phrases and applies Chinese, Japanese and Korean forms', () => withHanData(async () => {
  const cases: [string, HanRegion, HanRegion, string][] = [
    ['理发与发展，皇后和后面', 'cn', 'tw', '理髮與發展，皇后和後面'],
    ['一出剧、一出剧院', 'cn', 'tw', '一齣劇、一出劇院'],
    ['龍國', 'tw', 'jp', '竜国'],
    ['竜国', 'jp', 'tw', '龍國'],
    ['教育，真正的青年，鄉', 'tw', 'kr', '敎育，眞正的靑年，鄕'],
    ['敎育，眞正的靑年，鄕', 'kr', 'tw', '教育，真正的青年，鄉'],
    ['溫度', 'tw', 'hk', '温度'],
    ['温度', 'hk', 'tw', '溫度'],
    ['𰻝', 'cn', 'tw', '𰻞'],
  ];
  for (const [input, from, to, expected] of cases) {
    await prepareHanConversion(from, to);
    assert.equal(convertHan(input, from, to), expected, `${from}>${to}: ${input}`);
  }
  await prepareHanConversion('tw', 'cn');
  const simplified = convertHan('髮', 'tw', 'cn');
  assert.equal(simplified, '发');
  assert.equal(convertHan(simplified, 'cn', 'tw'), '發');
}));

test('Han conversion changes regional terminology only when enabled on Chinese routes', () => withHanData(async () => {
  const cases: [string, HanRegion, HanRegion, string, string][] = [
    ['软件', 'cn', 'tw', '軟件', '軟體'],
    ['軟體', 'tw', 'cn', '软体', '软件'],
    ['宽带', 'cn', 'hk', '寬帶', '寬頻'],
    ['寬頻', 'hk', 'cn', '宽频', '宽带'],
    ['軟體', 'tw', 'hk', '軟體', '軟件'],
    ['軟件', 'hk', 'tw', '軟件', '軟體'],
  ];
  for (const [input, from, to, forms, localized] of cases) {
    await prepareHanConversion(from, to);
    await prepareHanConversion(from, to, true);
    assert.equal(convertHan(input, from, to), forms, `${from}>${to}`);
    assert.equal(convertHan(input, from, to, true), localized, `${from}>${to}`);
  }
  assert.equal(convertHan('USB U盘', 'cn', 'tw'), 'USB U盤');
  assert.equal(convertHan('USB U盘', 'cn', 'tw', true), 'USB 隨身碟');
  for (const from of regions) {
    for (const to of regions) {
      const supported = cases.some(([, source, target]) => source === from && target === to);
      assert.equal(supportsRegionalTerms(from, to), supported, `${from}>${to}`);
      if (!supported) {
        await prepareHanConversion(from, to, true);
        assert.equal(convertHan('软件、寬頻、軟體', from, to, true), convertHan('软件、寬頻、軟體', from, to));
      }
    }
  }
}));

test('Han conversion preserves non-Han scalars and variation sequences inside phrases', () => withHanData(async () => {
  await prepareHanConversion('cn', 'tw');
  const untouched = 'ABC ひらがな カタカナ 한글 ① e\u0301 👩‍🔬 ❤️\t\r\n';
  assert.equal(convertHan(untouched + '头发\uFE00 头\u{E0100}发 头发', 'cn', 'tw'),
    untouched + '頭发\uFE00 头\u{E0100}發 頭髮');
  assert.equal(convertHan('𰻝\u{E01EF} 𰻝', 'cn', 'tw'), '𰻝\u{E01EF} 𰻞');
}));

test('Han conversion resolves compatible ideographs only in cross-region conversions', () => withHanData(async () => {
  await prepareHanConversion('kr', 'cn');
  const input = '龍金 﨑 ① 龍\u{E0100}';
  assert.equal(convertHan(input, 'kr', 'cn'), '龙金 﨑 ① 龍\u{E0100}');
  assert.equal(convertHan(input, 'kr', 'kr', true), input);
}));
