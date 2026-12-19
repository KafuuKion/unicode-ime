import test from 'node:test';
import assert from 'node:assert/strict';
import type { ArtResult } from '../src/art/engine.js';
import { exportFile, family, htmlDocument, plainText, rasterSize, svgDocument } from '../src/art/output.js';

const art: ArtResult = {
  columns: 3, rows: 2, font: '"Courier New", monospace', fontSize: 32, cellWidth: 24, cellHeight: 40,
  glyphs: [' ', '<', '&', '👩‍💻', '"'], indices: Uint16Array.of(0, 1, 2, 3, 4, 0),
  colors: Uint8ClampedArray.of(0,0,0, 255,3,16, 255,3,16, 0,200,255, 255,255,255, 0,0,0),
  background: 'dark',
};

test('text export preserves boundary spaces, line lengths and whole Unicode graphemes', async () => {
  const expected = ' <&\n👩‍💻" ';
  assert.equal(plainText(art), expected);
  const file = await exportFile(art, 'txt', new AbortController().signal);
  assert.equal(file.type, 'text/plain;charset=utf-8');
  assert.equal(await file.text(), expected);
});

test('HTML groups adjacent matching colors, escapes characters and keeps each cell', async () => {
  const file = await exportFile(art, 'html', new AbortController().signal);
  const html = await file.text();
  assert.equal(html, htmlDocument(art));
  assert.equal(html.match(/<i>/g)?.length, 6);
  assert.ok(html.includes('<i> </i><span style="color:#ff0310"><i>&lt;</i><i>&amp;</i></span>\n'));
  assert.ok(html.includes('<span style="color:#00c8ff"><i>👩‍💻</i>'));
  assert.ok(html.includes('font-family:&quot;Courier New&quot;, monospace'));
  assert.ok(html.includes("default-src 'none'"));
});

test('SVG keeps fixed coordinates, background and per-character colors, with no embedded markup', async () => {
  const file = await exportFile(art, 'svg', new AbortController().signal);
  const svg = await file.text();
  assert.equal(svg, svgDocument(art));
  assert.ok(svg.includes('viewBox="0 0 72 80"'));
  assert.ok(svg.includes('<text x="36" y="20" fill="#ff0310">&lt;</text>'));
  assert.ok(svg.includes('<text x="12" y="60" fill="#00c8ff">👩‍💻</text>'));
  assert.equal(svg.match(/<text /g)?.length, 4);
  const mono: ArtResult = { ...art, colors: null, background: 'light' };
  assert.ok(svgDocument(mono).includes('fill="#ffffff"/>'));
  assert.ok(htmlDocument(mono).includes('background:#ffffff;color:#000000'));
  assert.ok(!htmlDocument(mono).includes('<span'));
});

test('installed font names accept CJK and spaces without accepting declarations or URLs', () => {
  assert.equal(family('local', '  思源黑体 CN  '), '"思源黑体 CN", monospace');
  assert.equal(family('local', '";}body{color:red}'), null);
  assert.equal(family('local', 'url(https://example.com)'), null);
  assert.equal(family('local', ''), null);
});

test('raster export and preview respect independent size budgets and retain aspect ratio', () => {
  assert.deepEqual(rasterSize(art, true), [72, 80]);
  const wide = { ...art, columns: 320, rows: 10 };
  assert.deepEqual(rasterSize(wide, true), [4096, 213]);
  assert.deepEqual(rasterSize(wide, false), [2304, 120]);
  for (const exporting of [true, false]) {
    const [w, h] = rasterSize({ ...art, columns: 320, rows: 240 }, exporting);
    assert.ok(w * h <= (exporting ? 12e6 : 4e6));
    assert.ok(Math.abs(w / h - 0.8) < 0.001);
  }
});
