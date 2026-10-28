// Prepare the private native edition from this checkout's existing Web local art.
// No download, no publication. Remove it from a public build with the archive command below.
import { copyFile, mkdir, stat, readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const destination = new URL('Unicode IME/LocalArtwork/', root);
await mkdir(destination, { recursive: true });
for (const [source, target] of [['character.webp', 'native-snow-miku-character.webp'], ['sweets.json', 'native-snow-miku-sweets.json']]) {
  const input = new URL(`Web/local-art/snow-miku/${source}`, root);
  if (!(await stat(input)).isFile()) throw new Error(`Missing Web local artwork: ${source}`);
  if (source === 'sweets.json') {
    const data = JSON.parse(await readFile(input, 'utf8'));
    await writeFile(new URL(target, destination), JSON.stringify({ shapes: data.shapes.map(shape => ({ ...shape, evenodd: true })) }, null, 2) + '\n');
  } else {
    await copyFile(input, new URL(target, destination));
  }
}
process.stdout.write('Prepared the private native edition in Unicode IME/LocalArtwork/. Keep this folder and its App builds local.\n');
