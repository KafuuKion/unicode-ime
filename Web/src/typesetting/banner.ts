import { graphemes, isEmojiGrapheme } from '../core/unicode.js';

export interface BannerOptions {
  style: 'solid' | 'outline';
  ink: string;
  gap: number;
  wrap: number;
}

type Bitmap = readonly string[];
type Raster = (glyph: string, height: number) => Bitmap | null;
type Measure = (text: string) => number;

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

function bitmap(glyph: string, height: number, raster?: Raster): Bitmap {
  const builtin = alphabet[glyph];
  if (!builtin) {
    const rows = raster?.(glyph, height);
    const width = rows?.[0]?.length ?? 0;
    if (rows?.length === height && width > 0 && width <= 32 &&
      rows.every(row => row.length === width && /^[01]+$/.test(row))) return rows;
  }
  const small = (builtin ?? [31,17,27,21,27,17,31]).map(row => row.toString(2).padStart(5, '0'));
  if (height === 7) return small;
  return small.flatMap(row => {
    const double = row.replace(/[01]/g, '$&$&');
    return [double, double];
  });
}

// Triple the strokes before removing their interior so single-pixel diagonals stay visible.
function outline(rows: Bitmap): Bitmap {
  const scaled = rows.flatMap(row => {
    const wide = row.replace(/[01]/g, '$&$&$&');
    return [wide, wide, wide];
  });
  return scaled.map((row, y) => row.replace(/1/g, (_, x: number) =>
    row[x-1] === '1' && row[x+1] === '1' &&
    scaled[y-1]?.[x] === '1' && scaled[y+1]?.[x] === '1' ? '0' : '1'));
}

export function banner(text: string, options: BannerOptions, raster?: Raster, measure?: Measure): string {
  if (!text) return '';
  if (text.length > 32768 || options.ink.length > 1024) throw new RangeError();
  const first = graphemes(options.ink)[0];
  const ink = first && !/[\s\p{Cc}]/u.test(first) ? first : '█';
  const wide = isEmojiGrapheme(ink) || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff01-\uff60\uffe0-\uffe6]/u.test(ink);
  // Some browsers use CJK fallback for the block glyph even with a monospace family.
  const blank = measure ? [' ', '　', '  '].reduce((best, s) =>
    Math.abs(measure(s) - measure(ink)) < Math.abs(measure(best) - measure(ink)) ? s : best) : wide ? '　' : ' ';
  const gap = ' '.repeat(Math.max(0, Math.min(5, Math.trunc(options.gap))));
  const wrap = Math.max(0, Math.trunc(options.wrap));
  const resolution = measure && /[^\x00-\x7f]/.test(text) ? 14 : 7;
  const height = options.style === 'outline' ? resolution * 3 : resolution;
  const cache = new Map<string, Bitmap>();
  const blocks: string[] = [];
  // Count actual generated UTF-16 units, including separators and multi-code-point ink.
  let budget = 524288;
  function append(rows: string[]): void {
    budget -= height - 1 + (blocks.length ? 2 : 0);
    if (budget < 0) throw new RangeError();
    blocks.push(rows.join('\n'));
  }
  for (const line of text.split(/\r\n|[\r\n\u2028\u2029]/)) {
    let rows: string[] = Array(height).fill('');
    let count = 0;
    for (const glyph of graphemes(line)) {
      if (wrap && count === wrap) {
        append(rows);
        rows = Array(height).fill('');
        count = 0;
      }
      let tile = cache.get(glyph);
      if (!tile) {
        const source = bitmap(glyph, resolution, raster);
        const shape = options.style === 'outline' ? outline(source) : source;
        tile = shape.map(row => row.replace(/[01]/g, bit => bit === '1' ? ink : blank));
        cache.set(glyph, tile);
      }
      for (let y = 0; y < height; y++) {
        const segment = (count ? gap : '') + tile[y]!;
        budget -= segment.length;
        if (budget < 0) throw new RangeError();
        rows[y] += segment;
      }
      count++;
    }
    append(rows);
  }
  return blocks.join('\n\n');
}
