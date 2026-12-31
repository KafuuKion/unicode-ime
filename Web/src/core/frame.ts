import { graphemes } from './unicode.js';

export const FRAME_STYLES = ['burst', 'square', 'tanzaku', 'stress'] as const;
export const FRAME_FONTS = ['sans-serif', 'serif', 'monospace', 'system-ui', 'custom'] as const;
export const MAX_WRAP = 200;
export const MAX_LAYOUT_INPUT = 32768;
export const MAX_LAYOUT_OUTPUT = 262144;
export interface FrameOptions {
  frameStyle: typeof FRAME_STYLES[number];
  frameFont: typeof FRAME_FONTS[number];
  frameCustomFont: string;
  frameWrap: number;
  frameVertical: boolean;
  framePadding: boolean;
  frameCenter: boolean;
}
export type Measure = (text: string) => number;
export class FrameSizeError extends Error {}

export function layoutLines(text: string, tab = '    '): string[] {
  return text.replace(/\t/g, tab).split(/\r\n|[\r\n\u2028\u2029]/);
}

export function frameFamily(options: FrameOptions): string {
  if (options.frameFont !== 'custom') return options.frameFont;
  const name = options.frameCustomFont.trim().replace(/[\x00-\x1f\x7f]/g, '');
  return name ? JSON.stringify(name) + ', sans-serif' : 'sans-serif';
}

const verticalMarks: Record<string, string> = {
  '。':'︒', '、':'︑', '，':'︐', '…':'︙', '：':'︓', 'ー':'｜', '—':'︱',
  '！':'︕', '？':'︖', '；':'︔', '［':'﹇', '］':'﹈', '〈':'︿', '〉':'﹀', '〔':'︹', '〕':'︺',
  '「':'﹁', '」':'﹂', '『':'﹃', '』':'﹄', '（':'︵', '）':'︶', '(':'︵', ')':'︶',
  '【':'︻', '】':'︼', '《':'︽', '》':'︾', '→':'↓', '↓':'←', '←':'↑', '↑':'→',
};

export function textMetrics(measure: Measure, wrap: number) {
  const unit = measure('人');
  const space = measure(' ');
  const wide = measure('　');
  const hair = measure('\u200a');
  if (!(unit > 0 && space > 0 && wide > 0)) throw new FrameSizeError();

  function wrapLine(line: string): string[] {
    if (!wrap || measure(line) <= wrap * unit) return [line];
    const parts: string[] = [];
    let row = '', width = 0;
    for (const g of graphemes(line)) {
      const advance = measure(g);
      if (row && width + advance > wrap * unit) {
        parts.push(row);
        row = '';
        width = 0;
      }
      row += g;
      width += advance;
    }
    parts.push(row);
    return parts;
  }

  function spaces(width: number): string {
    if (width <= 0) return '';
    const full = Math.floor(width / wide);
    const rest = width - full * wide;
    const count = Math.floor(rest / space);
    const fraction = rest - count * space;
    if (hair > 0 && hair < space && fraction < space - hair / 2) {
      return '　'.repeat(full) + ' '.repeat(count) + '\u200a'.repeat(Math.round(fraction / hair));
    }
    return '　'.repeat(full) + ' '.repeat(Math.round(rest / space));
  }

  function fit(text: string, width: number, indent: number): string {
    const gap = width - measure(text);
    const before = spaces(indent);
    return before + text + spaces(gap - measure(before));
  }

  return { unit, wide, space, spaces, fit, wrapLine };
}

export interface VerticalOptions {
  wrap: number;
  rtl: boolean;
  punctuation: boolean;
  gap: number;
  align: 'top'|'middle'|'bottom';
}
export function verticalRows(lines: string[], options: VerticalOptions, measure: Measure): string[] {
  const { wrap, rtl, punctuation, gap, align } = options;
  const { unit, space, fit } = textMetrics(measure, wrap);
  const rows: string[] = [];
  const columns: string[][] = [];
  let height = 1, cell = unit * (1 + gap);
  for (const line of lines) {
    const glyphs = graphemes(line).map(g => punctuation ? verticalMarks[g] ?? g : g);
    const limit = wrap || glyphs.length || 1;
    if (!glyphs.length) columns.push([]);
    for (let i = 0; i < glyphs.length; i += limit) {
      const column = glyphs.slice(i, i + limit);
      columns.push(column);
      height = Math.max(height, column.length);
      for (const g of column) cell = Math.max(cell, measure(g) + gap * 2 * space);
    }
  }
  // One extended grapheme can make every cell much wider than a single glyph.
  const cells = height * columns.length;
  if (cells > 65536 || cells * cell / unit > MAX_LAYOUT_OUTPUT) throw new FrameSizeError();
  if (rtl) columns.reverse();
  for (let y = 0; y < height; y++) {
    rows.push(columns.map(column => {
      const offset = align === 'bottom' ? height - column.length : align === 'middle' ? Math.floor((height - column.length) / 2) : 0;
      const glyph = column[y - offset] ?? '';
      return fit(glyph, cell, glyph ? (cell - measure(glyph)) / 2 : 0);
    }).join(''));
  }
  return rows;
}

// The frame is plain text. Use the same metrics for line breaks, borders and padding.
export function frameText(input: string, options: FrameOptions, measure: Measure): string {
  if (!input) return '';
  // A single long line next to many short ones can expand quadratically in either direction.
  if (input.length > MAX_LAYOUT_INPUT) throw new FrameSizeError();
  const { frameStyle: style, frameWrap: wrap, framePadding: padded, frameCenter: center } = options;
  const vertical = style === 'tanzaku' || options.frameVertical;
  const { unit, wide, spaces, fit, wrapLine } = textMetrics(measure, wrap);
  const lines = layoutLines(input);
  const prefix: string[] = [];
  if (style === 'stress') {
    for (let i = 0; i < 4; i++) {
      const line = lines.length > 1 ? lines.shift()! : lines[0]!;
      for (const part of wrapLine(line)) prefix.push((i % 2 ? '　　　' : '') + part);
      prefix.push('　　　　' + (i % 2 ? '↙' : '↘'));
    }
  }

  const rows = vertical
    ? verticalRows(lines, { wrap, rtl:true, punctuation:true, gap:1, align:center ? 'middle' : 'top' }, measure)
    : lines.flatMap(wrapLine);

  const tag = style === 'tanzaku';
  const burst = style === 'burst' || style === 'stress';
  const [tl, top, tr, left, right, bl, bottom, br] = tag
    ? ['┏','━','┓','┃','┃','┗','━','┛'] as const
    : burst ? ['＿','人','＿','＞','＜','￣','Y^','￣'] as const
    : ['┌','─','┐','│','│','└','─','┘'] as const;
  const margin = (vertical ? 0 : wide) + (padded ? unit / 2 : 0);
  const content = rows.reduce((max, row) => Math.max(max, measure(row)), 0);
  const inset = padded && burst ? unit : 0;
  const hook = tag ? '-┷-' : '';
  const sides = measure(left + right);
  const corners = 2 * inset + measure(tl + hook + tr) - sides;
  // Fit the whole frame to an integral number of top tiles so the sides meet the corners.
  const pitch = measure(top);
  const step = measure(bottom);
  if (!(pitch > 0 && step > 0)) throw new FrameSizeError();
  const count = Math.max(1, Math.ceil((content + 2 * margin - corners) / pitch));
  const width = corners + count * pitch;
  if (rows.length * width / unit > MAX_LAYOUT_OUTPUT || count > MAX_LAYOUT_OUTPUT) throw new FrameSizeError();
  const half = Math.floor(count / 2);
  const head = spaces(inset) + tl + top.repeat(half) + hook + top.repeat(count - half) + tr;
  const available = width + sides - 2 * inset - measure(bl + br);
  const tiles = Math.max(1, Math.round(available / step));
  if (tiles > MAX_LAYOUT_OUTPUT) throw new FrameSizeError();
  const foot = spaces(inset) + bl + bottom.repeat(tiles) + br;
  const blank = spaces(inset / 2) + left + spaces(width - inset) + right;
  const pad = padded ? [blank] : [];
  const framed = rows.map(row => {
    const indent = (width - (center ? measure(row) : content)) / 2;
    return left + fit(row, width, indent) + right;
  });
  return [...prefix, head, ...pad, ...framed, ...pad, foot].join('\n');
}
