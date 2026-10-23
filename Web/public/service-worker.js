const SCOPE=self.registration.scope;
const CACHE_PREFIX=`unicode-ime-shell:${encodeURIComponent(SCOPE)}:`;
const CACHE=`${CACHE_PREFIX}__BUILD_VERSION__`;
const SHELL=[
  './','./index.html','./styles.css','./manifest.webmanifest','./icon.svg',
  './assets/main.js','./assets/localization.js','./assets/state/model.js','./assets/state/preferences.js',
  './assets/ui/app.js','./assets/ui/catalog.js','./assets/ui/dom.js','./assets/ui/layout.js','./assets/ui/notices.js',
  './assets/ui/result.js','./assets/ui/results.js','./assets/ui/settings.js',
  './assets/core/unicode.js','./assets/core/textStyles.js','./assets/core/braille.js',
  './assets/core/fractions.js','./assets/core/interleave.js','./assets/core/combining.js',
  './assets/core/percent.js','./assets/core/escapes.js','./assets/core/punycode.js',
  './assets/core/idn.js','./assets/core/dakuten.js','./assets/core/width.js','./assets/core/tag.js','./assets/core/operations.js'
];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin||!url.href.startsWith(SCOPE))return;event.respondWith((async()=>{let cache;try{cache=await caches.open(CACHE);const cached=await cache.match(request);if(cached)return cached;}catch{/* Network requests remain usable when cache storage is unavailable. */}const response=await fetch(request);if(response.ok&&cache)event.waitUntil(cache.put(request,response.clone()).catch(()=>{/* Cache quota failures must not reject successful network requests. */}));return response;})());});
