import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
const deploymentVersion=(process.env.CF_PAGES_COMMIT_SHA??process.env.GITHUB_SHA??`build-${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,40);
const serviceWorkerSource=await readFile('public/service-worker.js','utf8');
const marker='__BUILD_VERSION__';
if(!serviceWorkerSource.includes(marker))throw new Error(`Missing ${marker} in public/service-worker.js`);
const serviceWorker=serviceWorkerSource.replaceAll(marker,deploymentVersion);
if(serviceWorker.includes(marker))throw new Error(`Failed to replace ${marker} in service worker build output`);
await Promise.all([
  cp('index.html', 'dist/index.html'),
  cp('src/styles.css', 'dist/styles.css'),
  cp('public/manifest.webmanifest', 'dist/manifest.webmanifest'),
  writeFile('dist/service-worker.js',serviceWorker),
  cp('public/icon.svg', 'dist/icon.svg'),
]);

// Every emitted module must be precached, or the installed app breaks offline.
const emitted=(await readdir('dist/assets',{recursive:true})).filter(path=>path.endsWith('.js')).map(path=>`./assets/${path.split('\\').join('/')}`);
const missing=emitted.filter(path=>!serviceWorker.includes(`'${path}'`));
if(missing.length)throw new Error(`Service worker SHELL is missing: ${missing.join(', ')}`);
