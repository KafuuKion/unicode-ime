import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';

// `npm run build` writes the public site to dist/. `npm run build:local` writes a personal edition to
// dist-local/: the same site plus licensed character art, which stays outside Git and is never deployed.
const local=process.argv.includes('--local');
const out=local?'dist-local':'dist';
await mkdir(out, { recursive: true });
const deploymentVersion=(process.env.CF_PAGES_COMMIT_SHA??process.env.GITHUB_SHA??`build-${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,40);
const serviceWorkerSource=await readFile('public/service-worker.js','utf8');
const marker='__BUILD_VERSION__';
const designMarker='/* __DESIGN_ASSETS__ */{}';
if(!serviceWorkerSource.includes(marker))throw new Error(`Missing ${marker} in public/service-worker.js`);
if(!serviceWorkerSource.includes(designMarker))throw new Error(`Missing ${designMarker} in public/service-worker.js`);
let html=await readFile('index.html','utf8');
if(local){
  const tag='<html lang="en">';
  if(!html.includes(tag))throw new Error(`Missing ${tag} in index.html`);
  html=html.replace(tag,'<html lang="en" data-edition="local">');
}
const files=async dir=>(await readdir(dir,{recursive:true,withFileTypes:true})).filter(entry=>entry.isFile()).map(entry=>join(entry.parentPath,entry.name));
const url=path=>`./${relative(out,path).split('\\').join('/')}`;
await Promise.all([
  writeFile(`${out}/index.html`,html),
  cp('src/styles.css', `${out}/styles.css`),
  cp('public/manifest.webmanifest', `${out}/manifest.webmanifest`),
  cp('public/icon.svg', `${out}/icon.svg`),
  // Designs may carry files besides their modules, such as SVG artwork.
  ...(await files('src/designs')).filter(path=>extname(path)!=='.ts').map(path=>cp(path,join(out,'assets',relative('src',path)))),
]);
if(local){
  // The character is licensed for personal use only, and the sweet balloons adapt third-party artwork.
  const art=process.env.UNICODE_IME_LOCAL_ART??'local-art';
  for(const name of ['character.avif','character.webp','sweets.json']){
    const source=join(art,'snow-miku',name);
    await cp(source,`${out}/assets/designs/snowMiku/${name}`).catch(error=>{
      throw new Error(`The local edition needs ${source}; run scripts/prepare-local-art.mjs or set UNICODE_IME_LOCAL_ART to the folder holding snow-miku/ (${error.message})`);
    });
  }
}

// Every shell module must be precached, or the installed app breaks offline. Designs stay out of the shell:
// the service worker fetches each one when it is first chosen.
const isDesign=path=>path.startsWith('./assets/designs/');
const designs={};
for(const id of await readdir(`${out}/assets/designs`))designs[id]=(await files(`${out}/assets/designs/${id}`)).map(url).sort();
const serviceWorker=serviceWorkerSource.replaceAll(marker,deploymentVersion).replace(designMarker,JSON.stringify(designs));
if(serviceWorker.includes(marker))throw new Error(`Failed to replace ${marker} in service worker build output`);
await writeFile(`${out}/service-worker.js`,serviceWorker);
const emitted=(await files(`${out}/assets`)).filter(path=>path.endsWith('.js')).map(url);
const missing=emitted.filter(path=>!isDesign(path)&&!serviceWorker.includes(`'${path}'`));
if(missing.length)throw new Error(`Service worker SHELL is missing: ${missing.join(', ')}`);
const precachedDesigns=emitted.filter(path=>isDesign(path)&&serviceWorker.includes(`'${path}'`));
if(precachedDesigns.length)throw new Error(`Designs load on demand and must stay out of SHELL: ${precachedDesigns.join(', ')}`);
for(const path of emitted.filter(path=>!isDesign(path))){
  const source=await readFile(join(out,path),'utf8');
  if(/(?:from|import)\s*['"][^'"]*\/designs\//.test(source))throw new Error(`${path} imports a design statically; use import()`);
}
// The local art may not be redistributed, so the public site carries no raster images and no sweet balloons.
if(!local){
  const art=(await files(out)).filter(path=>/\.(?:avif|webp|png|jpe?g|gif)$/i.test(path)||/(?:^|[\\/])sweets\.json$/.test(path));
  if(art.length||html.includes('data-edition'))throw new Error(`The public build must not contain local art: ${art.join(', ')}`);
}
