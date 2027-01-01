import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { deepStrictEqual } from 'node:assert';
import { pathToFileURL } from 'node:url';
import { buildKaomoji } from './kaomoji.mjs';

// `npm run build` writes the public site to dist/. `npm run build:local` writes a personal edition to
// dist-local/: the same site plus licensed character art, which stays outside Git and is never deployed.
const local=process.argv.includes('--local');
const out=local?'dist-local':'dist';
await mkdir(out, { recursive: true });
const deploymentVersion=(process.env.CF_PAGES_COMMIT_SHA??process.env.GITHUB_SHA??`build-${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,40);
const serviceWorkerSource=await readFile('public/service-worker.js','utf8');
const marker='__BUILD_VERSION__';
const designMarker='/* __DESIGN_ASSETS__ */{}';
const kaomojiMarker='/* __KAOMOJI_FILES__ */[]';
const typesettingMarker='/* __TYPESETTING_FILES__ */[]';
const choyenMarker='/* __CHOYEN_FILES__ */[]';
const artMarker='/* __ART_FILES__ */[]';
const hanMarker='/* __HAN_FILES__ */[]';
const shellMarker='/* __SHELL_ASSETS__ */[]';
for (const required of [marker, designMarker, kaomojiMarker, artMarker, choyenMarker, typesettingMarker, hanMarker, shellMarker]) {
  if (!serviceWorkerSource.includes(required)) throw new Error(`Missing ${required} in public/service-worker.js`);
}
let html=await readFile('index.html','utf8');
if(local){
  const tag='<html lang="en">';
  if(!html.includes(tag))throw new Error(`Missing ${tag} in index.html`);
  html=html.replace(tag,'<html lang="en" data-edition="local">');
}
const files=async dir=>(await readdir(dir,{recursive:true,withFileTypes:true})).filter(entry=>entry.isFile()).map(entry=>join(entry.parentPath,entry.name));
const url=path=>`./${relative(out,path).split('\\').join('/')}`;
const hanSource = '../Packages/UnicodeCore/Sources/UnicodeCore/Resources/HanConversion';
const routes = JSON.parse(await readFile(join(hanSource, 'routes.json'), 'utf8'));
const { default: webRoutes } = await import(pathToFileURL(join(out, 'assets/core/hanConversionRoutes.js')).href);
deepStrictEqual(webRoutes, routes, 'Web and Swift Han routes differ. Run scripts/generate-han-conversion.py.');
const { stageFiles } = routes;
const hanDestination = join(out, 'assets/core/han');
const kaomoji = join(out, 'assets/kaomoji');
const typesetting = join(out, 'assets/typesetting');
const choyen = join(out, 'assets/choyen');
const lettering = join(choyen, 'hoshii.png');
const artPage = join(out, 'assets/art');
const sample = join(artPage, 'sample.avif');
const shellFiles = {
  'styles.css': 'src/styles.css',
  'manifest.webmanifest': 'public/manifest.webmanifest',
  'icon.svg': 'public/icon.svg',
  'OpenCC-LICENSE.txt': join(hanSource, 'OpenCC-LICENSE.txt'),
};
await mkdir(hanDestination, { recursive: true });
await buildKaomoji(kaomoji);
await Promise.all([
  cp('src/kaomoji/library.css', join(kaomoji, 'library.css')),
  ...['page.css', 'NOTICE.txt', 'hoshii.png', 'notobk-subset.otf', 'notoserifbk-subset.otf']
    .map(name => cp(join('src/choyen', name), join(choyen, name))),
  cp('src/typesetting/page.css', join(typesetting, 'page.css')),
  cp('src/art/art.css', join(artPage, 'art.css')),
  cp('src/art/sample.avif', sample),
  cp('src/art/IMEGrid.ttf', join(artPage, 'IMEGrid.ttf')),
  writeFile(`${out}/index.html`,html),
  ...Object.entries(shellFiles).map(([name, source]) => cp(source, join(out, name))),
  ...Object.entries(stageFiles).map(async ([id, name]) => {
    const bytes = await readFile(join(hanSource, `${id}.json`));
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    if (name !== `${id}-${hash}.json`) throw new Error(`Han dictionary is out of date: ${id}`);
    await writeFile(join(hanDestination, name), bytes);
  }),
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

// Optional features are cached on first use, then carried across PWA upgrades together.
// The license is available from Settings offline. Reading it never opts into the full library.
const kaomojiNotice=url(join(kaomoji, 'NOTICE.txt'));
const kaomojiFiles=(await files(kaomoji)).map(url).filter(file=>file!==kaomojiNotice).sort();
const choyenNotice=url(join(choyen, 'NOTICE.txt'));
const choyenFiles=(await files(choyen)).map(url).filter(file=>file!==choyenNotice).sort();
const typesettingFiles=(await files(typesetting)).map(url).sort();
const artFiles=(await files(artPage)).map(url).sort();
const designs={};
for(const id of await readdir(`${out}/assets/designs`))designs[id]=(await files(`${out}/assets/designs/${id}`)).map(url).sort();
const optionalFiles=new Set([...kaomojiFiles,...artFiles,...typesettingFiles,...choyenFiles,...Object.values(designs).flat()]);
const hanFiles = Object.values(stageFiles).map(name => url(join(hanDestination, name))).sort();
const emitted=(await files(`${out}/assets`)).filter(path=>path.endsWith('.js')).map(url);
const shellModules=emitted.filter(path=>!optionalFiles.has(path)).sort();
const shellAssets = [...Object.keys(shellFiles).map(name => `./${name}`), kaomojiNotice, choyenNotice, ...shellModules];
const serviceWorker=serviceWorkerSource.replaceAll(marker,deploymentVersion)
  .replace(kaomojiMarker,JSON.stringify(kaomojiFiles))
  .replace(typesettingMarker,JSON.stringify(typesettingFiles))
  .replace(choyenMarker,JSON.stringify(choyenFiles))
  .replace(artMarker,JSON.stringify(artFiles))
  .replace(designMarker,JSON.stringify(designs)).replace(hanMarker,JSON.stringify(hanFiles))
  .replace(shellMarker,JSON.stringify(shellAssets));
if(serviceWorker.includes(marker))throw new Error(`Failed to replace ${marker} in service worker build output`);
await writeFile(`${out}/service-worker.js`,serviceWorker);
for(const path of shellModules){
  const source=await readFile(join(out,path),'utf8');
  if(/(?:from|import)\s*['"][^'"]*\/(?:designs|kaomoji|art|choyen|typesetting)\//.test(source))throw new Error(`${path} imports an optional feature statically; use import()`);
}
// The only licensed public photo is this reduced and credited character-art sample.
// The local edition’s theme images and sweet balloons must stay out of the public site.
if(!local){
  const digest = createHash('sha256').update(await readFile(sample)).digest('hex');
  if(digest!=='d8783aa4472541f22cda0f85024b70281df5e5c732ff33f2c3e2fca0f6c41495')throw new Error('The licensed sample photo has changed. Check its attribution and distribution rights.');
  const imageHash = createHash('sha256').update(await readFile(lettering)).digest('hex');
  if(imageHash!=='2793ae33eae52be38acb92d8407333b699e94fac12270ff76280b07e8c451640')throw new Error('The original choyen lettering has changed. Check NOTICE.txt.');
  const art=(await files(out)).filter(path=>path!==sample && path!==lettering).filter(path=>/\.(?:avif|webp|png|jpe?g|gif)$/i.test(path)||/(?:^|[\\/])sweets\.json$/.test(path));
  if(art.length||html.includes('data-edition'))throw new Error(`The public build must not contain local art: ${art.join(', ')}`);
}
