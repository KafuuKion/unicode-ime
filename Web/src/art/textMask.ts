import { blockIndex, sampleRows, fullIndex } from './blocks.js';
import { graphemes } from '../core/unicode.js';
import { MAX_COLUMNS, MAX_ROWS } from './engine.js';
import { frameBudget } from './processing.js';

export interface MaskOptions {
  font: string | null;
  weight: number;
  style: 'solid'|'outline';
  height: number;
  gap: number;
  wrap: number;
}

export interface WrapInfo {
  min: number;
  max: number;
  counts: number[];
  widthLimited: boolean;
}

export interface TextMask {
  columns: number;
  rows: number;
  coverage: Float32Array;
  blocks?: Uint16Array;
}

// Original 5 × 7 lettering. Each number encodes one row from left (16) to right (1).
const alphabet: Readonly<Record<string, readonly number[]>> = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30],
  C:[15,16,16,16,16,16,15], D:[28,18,17,17,17,18,28],
  E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16],
  G:[15,16,16,23,17,17,14], H:[17,17,17,31,17,17,17],
  I:[31,4,4,4,4,4,31], J:[15,2,2,2,2,18,12],
  K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
  M:[17,27,21,21,17,17,17], N:[17,25,25,21,19,19,17],
  O:[14,17,17,17,17,17,14], P:[30,17,17,30,16,16,16],
  Q:[14,17,17,17,21,18,13], R:[30,17,17,30,20,18,17],
  S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4],
  U:[17,17,17,17,17,17,14], V:[17,17,17,17,17,10,4],
  W:[17,17,17,21,21,21,10], X:[17,17,10,4,10,17,17],
  Y:[17,17,10,4,4,4,4], Z:[31,1,2,4,8,16,31],
  a:[0,0,14,1,15,17,15], b:[16,16,30,17,17,17,30],
  c:[0,0,15,16,16,16,15], d:[1,1,15,17,17,17,15],
  e:[0,0,14,17,31,16,14], f:[3,4,4,14,4,4,4],
  g:[0,15,17,17,15,1,14], h:[16,16,30,17,17,17,17],
  i:[4,0,12,4,4,4,14], j:[2,0,6,2,2,18,12],
  k:[16,16,18,20,24,20,18], l:[12,4,4,4,4,4,14],
  m:[0,0,26,21,21,21,21], n:[0,0,30,17,17,17,17],
  o:[0,0,14,17,17,17,14], p:[0,30,17,17,30,16,16],
  q:[0,15,17,17,15,1,1], r:[0,0,22,25,16,16,16],
  s:[0,0,15,16,14,1,30], t:[8,8,30,8,8,9,6],
  u:[0,0,17,17,17,19,13], v:[0,0,17,17,17,10,4],
  w:[0,0,17,17,21,21,10], x:[0,0,17,10,4,10,17],
  y:[0,17,17,17,15,1,14], z:[0,0,31,2,4,8,31],
  '0':[14,17,19,21,25,17,14], '1':[4,12,4,4,4,4,14],
  '2':[14,17,1,2,4,8,31], '3':[30,1,1,14,1,1,30],
  '4':[2,6,10,18,31,2,2], '5':[31,16,16,30,1,1,30],
  '6':[6,8,16,30,17,17,14], '7':[31,1,2,4,4,8,8],
  '8':[14,17,17,14,17,17,14], '9':[14,17,17,15,1,2,12],
  ' ':[0,0,0,0,0,0,0], '!':[4,4,4,4,4,0,4],
  '"':[10,10,10,0,0,0,0], '#':[10,10,31,10,31,10,10],
  '$':[4,15,20,14,5,30,4], '%':[25,25,2,4,8,19,19],
  '&':[12,18,18,12,21,18,13], "'":[4,4,8,0,0,0,0],
  '(':[2,4,8,8,8,4,2], ')':[8,4,2,2,2,4,8],
  '*':[0,4,21,14,21,4,0], '+':[0,4,4,31,4,4,0],
  ',':[0,0,0,0,0,4,8], '-':[0,0,0,31,0,0,0],
  '.':[0,0,0,0,0,0,4], '/':[1,1,2,4,8,16,16],
  ':':[0,0,4,0,0,4,0], ';':[0,0,4,0,0,4,8],
  '<':[1,2,4,8,4,2,1], '=':[0,0,31,0,31,0,0],
  '>':[16,8,4,2,4,8,16], '?':[14,17,1,2,4,0,4],
  '@':[14,17,23,21,23,16,15], '[':[14,8,8,8,8,8,14],
  '\\':[16,16,8,4,2,1,1], ']':[14,2,2,2,2,2,14],
  '^':[4,10,17,0,0,0,0], '_':[0,0,0,0,0,0,31],
  '`':[8,4,2,0,0,0,0], '{':[3,4,4,8,4,4,3],
  '|':[4,4,4,4,4,4,4], '}':[24,4,4,2,4,4,24],
  '~':[0,0,9,21,18,0,0],
};

function dots(bits: readonly number[], height: number): TextMask {
  const scale = height / 7;
  const columns = 5 * scale;
  const coverage = new Float32Array(columns * height);
  for (let y = 0; y < height; y++) {
    const row = bits[Math.floor(y / scale)]!;
    for (let x = 0; x < columns; x++) {
      coverage[y * columns + x] = (row >> (4 - Math.floor(x / scale))) & 1;
    }
  }
  return { columns, rows:height, coverage };
}

// Expand the classic grid before removing interiors, keeping its single-dot diagonals intact.
// For sampled fonts retain the fractional coverage at both edges of a stroke.
function outline(source: TextMask, scale: number): TextMask {
  const columns = source.columns * scale, rows = source.rows * scale;
  if (columns > MAX_COLUMNS) throw new RangeError();
  const coverage = new Float32Array(columns * rows);
  const value = (x: number, y: number): number =>
    source.coverage[Math.floor(y / scale) * source.columns + Math.floor(x / scale)]!;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const center = value(x, y);
      const inner = x && y && x + 1 < columns && y + 1 < rows
        ? Math.min(center, value(x - 1, y), value(x + 1, y), value(x, y - 1), value(x, y + 1)) : 0;
      coverage[y * columns + x] = center - inner;
    }
  }
  if (source.blocks && scale===1) {
    const blocks = source.blocks.slice();
    for (let i=0;i<blocks.length;i++) if (!coverage[i]) blocks[i]=0;
    return {columns,rows,coverage,blocks};
  }
  return { columns, rows, coverage };
}

// Measure all glyphs against a common baseline, including accents, descenders and font fallback.
// Each output cell averages 4 × 4 samples. One bounded scratch canvas is reused across the string.
async function sampler(glyphs: Set<string>, options: MaskOptions, height: number,
  aspect: number, grid:number, checkpoint: () => Promise<void> | undefined) {
  const canvas = document.createElement('canvas');
  const subRows = sampleRows(grid);
  const scale = grid===3 ? 6 : 4;
  canvas.width = MAX_COLUMNS * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.font = options.font === null ? '500 100px sans-serif' : options.weight + ' 100px ' + options.font;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.direction = 'ltr';
  const base = ctx.measureText('Hg');
  let ascent = base.actualBoundingBoxAscent, descent = base.actualBoundingBoxDescent;
  const metrics = new Map<string, TextMetrics>();
  for (const glyph of glyphs) {
    const pause = checkpoint();
    if (pause) await pause;
    const m = ctx.measureText(glyph);
    ascent = Math.max(ascent, m.actualBoundingBoxAscent);
    descent = Math.max(descent, m.actualBoundingBoxDescent);
    metrics.set(glyph,m);
  }
  const sy = height / Math.max(1, ascent + descent);
  const sx = sy * aspect;
  return (glyph: string): TextMask => {
    const m = metrics.get(glyph)!;
    const left = Math.min(0, -m.actualBoundingBoxLeft);
    const width = Math.max(m.width, m.actualBoundingBoxRight) - left;
    const columns = Math.max(1, Math.ceil(width * sx - 1e-9));
    if (columns > MAX_COLUMNS) throw new RangeError();
    const coverage = new Float32Array(columns * height);
    const blocks = grid ? new Uint16Array(coverage.length) : null;
    const samples = new Float32Array(2*subRows);
    const pixelWidth = columns * scale;
    ctx.clearRect(0, 0, pixelWidth, canvas.height);
    ctx.setTransform(sx * scale, 0, 0, sy * scale, 0, 0);
    ctx.fillText(glyph, -left, ascent);
    ctx.resetTransform();
    const data = ctx.getImageData(0, 0, pixelWidth, canvas.height).data;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < columns; x++) {
        let alpha = 0;
        samples.fill(0);
        for (let dy = 0; dy < scale; dy++) {
          const start = ((y * scale + dy) * pixelWidth + x * scale) * 4 + 3;
          for (let dx = 0; dx < scale; dx++) {
            const a = data[start + dx * 4]!;
            alpha += a;
            if (blocks) {
              const k = Math.floor(dy*subRows/scale)*2 + Math.floor(dx*2/scale);
              samples[k] = samples[k]! + a * samples.length / (255*scale*scale);
            }
          }
        }
        if (blocks) blocks[y*columns+x] = blockIndex(samples,grid);
        coverage[y * columns + x] = alpha / (255 * scale * scale);
      }
    }
    return {columns, rows:height, coverage, ...blocks && {blocks}};
  };
}

export async function textMask(text: string, options: MaskOptions, aspect: number, signal: AbortSignal, report?: (info: WrapInfo) => void, grid=0): Promise<TextMask> {
  signal.throwIfAborted();
  const {font, weight, gap, wrap, style} = options;
  const valid = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
  if (!text || text.length > 32768 || !Number.isFinite(aspect) || aspect <= 0 ||
      !valid(gap,0,5) || !valid(wrap,0,MAX_COLUMNS) ||
      (font !== null && (!font.trim() || !valid(weight,1,1000) || !valid(options.height,7,64)))) throw new RangeError();

  const checkpoint = frameBudget(signal);
  const classic = font === null;
  const height = classic ? (/[^\x00-\x7f]/.test(text.replace(/[\u2028\u2029]/g,'')) ? 14 : 7) : options.height;
  const multiplier = classic && style === 'outline' ? 3 : 1;
  const lineHeight = height * multiplier;
  const lines = text.split(/\r\n|[\n\r\u2028\u2029]/).map(line=>graphemes(line.replace(/\t/g,'    ')));
  if (lines.length * (lineHeight + 1) - 1 > MAX_ROWS) throw new RangeError();
  const sampled = new Set<string>();
  for (const chars of lines) {
    if (!wrap && chars.length > MAX_COLUMNS) throw new RangeError();
    for (const glyph of chars) if (!classic || !alphabet[glyph]) sampled.add(glyph);
  }
  const sample = sampled.size ? await sampler(sampled, options, height, aspect, grid, checkpoint) : null;
  const cache = new Map<string, TextMask>();
  const maxLines = Math.floor((MAX_ROWS + 1) / (lineHeight + 1));
  const tiles: TextMask[][] = [];
  let totalWidth = 0;
  for (const line of lines) {
    const row: TextMask[] = [];
    for (const glyph of line) {
      const pause = checkpoint();
      if (pause) await pause;
      let tile = cache.get(glyph);
      if (!tile) {
        const source = classic && alphabet[glyph] ? dots(alphabet[glyph], height) : sample!(glyph);
        tile = style === 'outline' ? outline(source, multiplier) : source;
        cache.set(glyph, tile);
      }
      totalWidth += tile.columns;
      if (tile.columns > MAX_COLUMNS || totalWidth > MAX_COLUMNS * maxLines) throw new RangeError();
      row.push(tile);
    }
    tiles.push(row);
  }

  // Pack the exact rendered widths. The maximum is the longest run that fits with
  // width-only wrapping. The minimum must also fit all lines within the row budget.
  function pack(limit: number): TextMask[][] {
    const result: TextMask[][] = [];
    for (const line of tiles) {
      let width = 0;
      let row: TextMask[] = [];
      for (const tile of line) {
        if (row.length === limit || width + tile.columns > MAX_COLUMNS) {
          result.push(row);
          row = [];
          width = 0;
        }
        row.push(tile);
        width += tile.columns + gap;
      }
      result.push(row);
    }
    return result;
  }

  const natural = pack(MAX_COLUMNS);
  const widthLimited = natural.length > lines.length;
  if (natural.length > maxLines || (!wrap && widthLimited)) throw new RangeError();
  const max = Math.max(1, ...natural.map(line => line.length));
  let min = 1, high = max;
  while (min < high) {
    const middle = Math.floor((min + high) / 2);
    if (pack(middle).length > maxLines) min = middle + 1;
    else high = middle;
  }
  const output = !wrap || wrap >= max ? natural : pack(Math.max(min, wrap));
  const columns = Math.max(1, ...output.map(line =>
    line.reduce((width, tile) => width + tile.columns + gap, -gap)));
  const rows = output.length * (lineHeight + 1) - 1;
  const coverage = new Float32Array(rows * columns);
  const blocks = grid ? new Uint16Array(coverage.length) : null;
  for (const [index, line] of output.entries()) {
    let x = 0;
    for (const tile of line) {
      for (let y = 0; y < lineHeight; y++) {
        const start = y * tile.columns;
        const dst=(index * (lineHeight+1) + y)*columns+x;
        coverage.set(tile.coverage.subarray(start, start + tile.columns), dst);
        if (blocks) {
          if (tile.blocks) blocks.set(tile.blocks.subarray(start,start+tile.columns),dst);
          else for (let j=0;j<tile.columns;j++) if (coverage[dst+j]) blocks[dst+j]=fullIndex(grid);
        }
      }
      x += tile.columns + gap;
    }
  }
  report?.({ min, max, widthLimited, counts:output.map(line => line.length) });
  return { columns, rows, coverage, ...blocks && {blocks} };
}
