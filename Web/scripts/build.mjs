import { cp, mkdir } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
await Promise.all([
  cp('index.html', 'dist/index.html'),
  cp('src/styles.css', 'dist/styles.css'),
  cp('public/manifest.webmanifest', 'dist/manifest.webmanifest'),
  cp('public/service-worker.js', 'dist/service-worker.js'),
  cp('public/icon.svg', 'dist/icon.svg'),
]);
