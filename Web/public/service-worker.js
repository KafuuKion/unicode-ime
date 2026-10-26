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
// Optional designs' files, listed by the build. A design is fetched the first time it is chosen and cached like
// any other request; an update carries forward only the designs the previous version already held. Of a design's
// images it carries only those already fetched, since a browser takes one of a picture's alternative formats.
const DESIGNS=/* __DESIGN_ASSETS__ */{};
const isImage=file=>/\.(?:avif|webp|png|jpe?g)$/i.test(file);
// Whatever a version caches is asked of the server again, never taken from the HTTP cache as it stands: a server
// that sends no Cache-Control lets the browser treat a file as fresh for a while after fetching it, and an update
// would then seal the previous build's copy into the new version's cache.
const fresh=file=>new Request(file,{cache:'no-cache'});
async function carryDesigns(cache){
  const previous=(await caches.keys()).filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE);
  for(const files of Object.values(DESIGNS)){
    for(const key of previous){
      const old=await caches.open(key);
      const held=await Promise.all(files.map(file=>old.match(file)));
      if(!held.some(Boolean))continue;
      // A design that cannot be refreshed now is fetched again the next time it is shown.
      await cache.addAll(files.filter((file,index)=>!isImage(file)||held[index]).map(fresh)).catch(()=>{});
      break;
    }
  }
}
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(async cache=>{await cache.addAll(SHELL.map(fresh));await carryDesigns(cache);})));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin||!url.href.startsWith(SCOPE))return;event.respondWith((async()=>{let cache;try{cache=await caches.open(CACHE);const cached=await cache.match(request);if(cached)return cached;}catch{/* Network requests remain usable when cache storage is unavailable. */}const response=await fetch(request,request.mode==='navigate'?undefined:{cache:'no-cache'});if(response.ok&&cache)event.waitUntil(cache.put(request,response.clone()).catch(()=>{/* Cache quota failures must not reject successful network requests. */}));return response;})());});
