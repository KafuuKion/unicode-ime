import { blockShape } from './blocks.js';
import type { ArtResult } from './engine.js';

export const fonts = {
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
  courier: '"Courier New", Courier, monospace',
  system: 'system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
};
export type Font = keyof typeof fonts | 'local';
export type Format = 'txt' | 'html' | 'svg' | 'png';

// A single local family name, never an arbitrary CSS declaration.
export function family(id: Font, name: string): string | null {
  if (id !== 'local') return fonts[id];
  const clean = name.trim();
  if (!/^[\p{L}\p{N}\p{M} ._()-]{1,80}$/u.test(clean)) return null;
  return '"' + clean + '", monospace';
}

export function plainText(art: ArtResult): string {
  const lines: string[] = [];
  for (let row = 0; row < art.rows; row++) {
    let text = '';
    for (let i = row * art.columns; i < (row + 1) * art.columns; i++) text += art.glyphs[art.indices[i]!]!;
    lines.push(text);
  }
  return lines.join('\n');
}

const hex = Array.from({ length: 256 }, (_, n) => n.toString(16).padStart(2, '0'));
function ink(art: ArtResult, i: number): string {
  const rgb = art.colors;
  if (!rgb) return art.background === 'dark' ? '#ffffff' : '#000000';
  return '#' + hex[rgb[i * 3]!] + hex[rgb[i * 3 + 1]!] + hex[rgb[i * 3 + 2]!];
}
const paper = (art: ArtResult): string => art.background === 'dark' ? '#000000' : '#ffffff';
const escape = (s: string): string => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

// Store one path per block glyph. Both formats work even on systems
// without a font for the Unicode sextant and octant ranges.
function blockDefs(glyphs:string[]):string {
  return glyphs.map((glyph,i) => {
    const rects = blockShape(glyph);
    if (!rects) return '';
    const path = rects.map(([x,y,r,b])=>'M'+x*24+' '+y*24+'H'+r*24+'V'+b*24+'H'+x*24+'Z').join('');
    return '<path id="b'+i+'" shape-rendering="crispEdges" d="'+path+'"/>';
  }).join('');
}

// Keep each grapheme in its own fixed cell, including wide and proportional glyphs.
// Consecutive cells of the same color share a single style. No external fonts or scripts.
export function htmlDocument(art: ArtResult): string {
  const { columns, rows, cellWidth, cellHeight, fontSize, font } = art;
  const width = cellWidth / fontSize, height = cellHeight / fontSize;
  const defs = blockDefs(art.glyphs);
  const glyphs = art.glyphs.map((glyph,i) => blockShape(glyph)
    ? '<i><svg viewBox="0 0 24 24" preserveAspectRatio="none" aria-hidden="true"><use href="#b'+i+'"/></svg><b>'+glyph+'</b></i>'
    : '<i>' + escape(glyph) + '</i>');
  const lines: string[] = [];
  for (let y = 0; y < rows; y++) {
    let line = '', last = '';
    for (let i = y * columns; i < (y + 1) * columns; i++) {
      const color = ink(art, i);
      if (art.colors && color !== last && art.glyphs[art.indices[i]!] !== ' ') {
        if (last) line += '</span>';
        line += '<span style="color:' + color + '">';
        last = color;
      }
      line += glyphs[art.indices[i]!]!;
    }
    lines.push(line + (last ? '</span>' : ''));
  }
  return '<!doctype html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>ASCII Art (Unicode IME)</title>' +
    '<style>body{margin:0;background:' + paper(art) + ';color:' + ink(art, 0) + '}pre{margin:auto;width:max-content;white-space:pre;' +
    'font-size:min(18px,' + (100 / (columns * width)) + 'vw);line-height:' + height + ';font-variant-ligatures:none}i{font-style:normal;display:inline-block;' +
    'text-align:center;vertical-align:top;width:' + width + 'em;height:' + height + 'em}i svg{display:block;width:100%;height:100%;fill:currentColor}b{position:absolute;opacity:0}</style></head><body>' +
    (defs ? '<svg width="0" height="0" style="position:absolute"><defs>'+defs+'</defs></svg>' : '') +
    '<pre dir="ltr" style="font-family:' + escape(font) + '">' + lines.join('\n') + '</pre></body></html>\n';
}

export function svgDocument(art: ArtResult): string {
  const { columns, rows, cellWidth, cellHeight, fontSize, font } = art;
  const width = columns * cellWidth, height = rows * cellHeight;
  const cells = ['<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">',
    '<rect width="100%" height="100%" fill="' + paper(art) + '"/>',
    '<g font-family="' + escape(font) + '" font-size="' + fontSize + '" text-anchor="middle" dominant-baseline="central" fill="' + ink(art, 0) + '">'];
  const defs = blockDefs(art.glyphs);
  if (defs) cells.push('<defs>'+defs+'</defs>');
  const glyphs = art.glyphs.map(escape);
  for (let i = 0; i < art.indices.length; i++) {
    const glyph = glyphs[art.indices[i]!]!;
    if (glyph === ' ') continue;
    const x = (i % columns + .5) * cellWidth, y = (Math.floor(i / columns) + .5) * cellHeight;
    if (blockShape(glyph)) {
      cells.push('<use href="#b'+art.indices[i]+'" transform="translate('+(x-cellWidth/2)+' '+(y-cellHeight/2)+') scale('+cellWidth/24+' '+cellHeight/24+')"'+(art.colors ? ' fill="'+ink(art,i)+'"' : '')+'/>');
      continue;
    }
    cells.push('<text x="' + x + '" y="' + y + '"' + (art.colors ? ' fill="' + ink(art, i) + '"' : '') + '>' + glyph + '</text>');
  }
  cells.push('</g></svg>\n');
  return cells.join('');
}

export function rasterSize(art: ArtResult, exporting: boolean): [number, number] {
  const w = art.columns * art.cellWidth, h = art.rows * art.cellHeight;
  const longest = exporting ? 4096 : 2304;
  const scale = Math.min(1, longest / Math.max(w, h), Math.sqrt((exporting ? 12e6 : 4e6) / (w * h)));
  return [Math.max(1, Math.floor(w * scale)), Math.max(1, Math.floor(h * scale))];
}

export async function paint(art: ArtResult, signal: AbortSignal, exporting = false): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  const [w, h] = rasterSize(art, exporting);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.fillStyle = paper(art);
  ctx.fillRect(0, 0, w, h);
  const dx = w / art.columns, dy = h / art.rows;
  const sx = dx / art.cellWidth, sy = dy / art.cellHeight;
  ctx.scale(sx,sy);
  ctx.font = art.fontSize + 'px ' + art.font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = ink(art, 0);
  let start = performance.now();
  for (let y = 0; y < art.rows; y++) {
    if (performance.now() - start > 10) {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
    if (signal.aborted) {
      canvas.width = 0;
      throw new DOMException('Cancelled', 'AbortError');
    }
    for (let x = 0; x < art.columns; x++) {
      const i = y * art.columns + x;
      const glyph = art.glyphs[art.indices[i]!]!;
      if (glyph === ' ') continue;
      if (art.colors) ctx.fillStyle = ink(art, i);
      const rects = blockShape(glyph);
      if (!rects) ctx.fillText(glyph, (x + .5) * art.cellWidth, (y + .5) * art.cellHeight);
      else for (const [left,top,right,bottom] of rects) {
        const x0 = Math.round((x+left)*dx), y0 = Math.round((y+top)*dy);
        const x1 = Math.round((x+right)*dx), y1 = Math.round((y+bottom)*dy);
        ctx.fillRect(x0/sx,y0/sy,(x1-x0)/sx,(y1-y0)/sy);
      }
    }
  }
  return canvas;
}

export async function exportFile(art: ArtResult, format: Format, signal: AbortSignal): Promise<Blob> {
  switch (format) {
    case 'txt': return new Blob([plainText(art)], { type: 'text/plain;charset=utf-8' });
    case 'html': return new Blob([htmlDocument(art)], { type: 'text/html;charset=utf-8' });
    case 'svg': return new Blob([svgDocument(art)], { type: 'image/svg+xml;charset=utf-8' });
    case 'png': {
      const canvas = await paint(art, signal, true);
      try {
        return await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png');
        });
      } finally { canvas.width = 0; }
    }
  }
}
