const SCOPE=self.registration.scope;
const CACHE_PREFIX=`unicode-ime-shell:${encodeURIComponent(SCOPE)}:`;
const CACHE=`${CACHE_PREFIX}__BUILD_VERSION__`;
const HAN_CACHE=`unicode-ime-han:${encodeURIComponent(SCOPE)}`;
const SHELL=[
  './','./index.html', .../* __SHELL_ASSETS__ */[]
];
// Dictionary files are fetched only when a conversion uses their stage. Content hashes let
// successive versions reuse a downloaded stage without mixing older dictionary contents.
const HAN_FILES=/* __HAN_FILES__ */[];
const hanUrls=new Set(HAN_FILES.map(file=>new URL(file,SCOPE).href));
// Optional designs' files, listed by the build. A design is fetched the first time it is chosen and cached like
// any other request; an update carries forward only the designs the previous version already held. Of a design's
// images it carries only those already fetched, since a browser takes one of a picture's alternative formats.
const DESIGNS=/* __DESIGN_ASSETS__ */{};
const KAOMOJI_FILES=/* __KAOMOJI_FILES__ */[];
const CHOYEN_FILES=/* __CHOYEN_FILES__ */[];
const TYPESETTING_FILES=/* __TYPESETTING_FILES__ */[];
const ART_FILES=/* __ART_FILES__ */[];
const isImage=file=>/\.(?:avif|webp|png|jpe?g)$/i.test(file);
// Whatever a version caches is asked of the server again, never taken from the HTTP cache as it stands: a server
// that sends no Cache-Control lets the browser treat a file as fresh for a while after fetching it, and an update
// would then seal the previous build's copy into the new version's cache.
const fresh=file=>new Request(file,{cache:'no-cache'});
async function carryOptionalFiles(cache){
  const previous=(await caches.keys()).filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE);
  for(const files of [...Object.values(DESIGNS),KAOMOJI_FILES,ART_FILES,CHOYEN_FILES,TYPESETTING_FILES]){
    for(const key of previous){
      const old=await caches.open(key);
      const held=await Promise.all(files.map(file=>old.match(file)));
      if(!held.some(Boolean))continue;
      // An optional feature that cannot be refreshed now is fetched again the next time it is shown.
      await cache.addAll(files.filter((file,index)=>!isImage(file)||held[index]).map(fresh)).catch(()=>{});
      break;
    }
  }
}
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(async cache=>{await cache.addAll(SHELL.map(fresh));await carryOptionalFiles(cache);})));
async function removeOutdatedHanStages(){
  if(!(await caches.has(HAN_CACHE)))return;
  const cache=await caches.open(HAN_CACHE);
  await Promise.all((await cache.keys()).filter(request=>!hanUrls.has(request.url)).map(request=>cache.delete(request)));
}
async function fetchHanStage(request){
  try{
    const cached=await caches.match(request,{cacheName:HAN_CACHE});
    if(cached)return cached;
  }catch{/* Network requests remain usable when cache storage is unavailable. */}
  // The page validates the complete dictionary before storing it in HAN_CACHE.
  return fetch(request,{cache:'no-cache'});
}
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
  caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))),
  removeOutdatedHanStages().catch(()=>{}),
]).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin||!url.href.startsWith(SCOPE))return;if(hanUrls.has(url.href)){event.respondWith(fetchHanStage(request));return;}event.respondWith((async()=>{let cache;try{cache=await caches.open(CACHE);const cached=await cache.match(request);if(cached)return cached;}catch{/* Network requests remain usable when cache storage is unavailable. */}const response=await fetch(request,request.mode==='navigate'?undefined:{cache:'no-cache'});if(response.ok&&cache)event.waitUntil(cache.put(request,response.clone()).catch(()=>{/* Cache quota failures must not reject successful network requests. */}));return response;})());});
