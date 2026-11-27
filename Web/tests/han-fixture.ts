import { readFileSync } from 'node:fs';

export function hanDataResponse(input: RequestInfo | URL): Response {
  const url = input instanceof Request ? new URL(input.url) : new URL(input);
  const match = url.pathname.match(/\/han\/([A-Za-z]+)-[a-f0-9]{16}\.json$/u);
  if (!match) throw new Error(`Unexpected Han dictionary URL ${url.href}`);
  const resource = new URL(`../../../Packages/UnicodeCore/Sources/UnicodeCore/Resources/HanConversion/${match[1]}.json`, import.meta.url);
  return new Response(readFileSync(resource, 'utf8'));
}

export async function withHanData(body: () => Promise<void>): Promise<void> {
  const original = globalThis.fetch;
  globalThis.fetch = async input => hanDataResponse(input);
  try {
    await body();
  } finally {
    globalThis.fetch = original;
  }
}
