const CACHE='unicode-ime-shell-__BUILD_VERSION__';
const SHELL=[
  './','./index.html','./styles.css','./manifest.webmanifest','./icon.svg',
  './assets/main.js','./assets/localization.js','./assets/ui/app.js','./assets/state/model.js','./assets/state/preferences.js',
  './assets/core/unicode.js','./assets/core/textStyles.js','./assets/core/braille.js',
  './assets/core/fractions.js','./assets/core/interleave.js','./assets/core/combining.js',
  './assets/core/percent.js','./assets/core/escapes.js','./assets/core/punycode.js',
  './assets/core/idn.js','./assets/core/dakuten.js','./assets/core/katakana.js','./assets/core/operations.js'
];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')void self.skipWaiting();});
self.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin)return;event.respondWith(caches.match(request).then(cached=>cached??fetch(request).then(response=>{if(response.ok){const copy=response.clone();void caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;})));});
