import { rm } from 'node:fs/promises';

await rm(process.argv.includes('--local') ? 'dist-local' : 'dist', { recursive: true, force: true });
