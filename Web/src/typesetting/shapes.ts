import { layoutLines, MAX_LAYOUT_INPUT, MAX_LAYOUT_OUTPUT } from '../core/frame.js';
import { graphemes } from '../core/unicode.js';

export interface ShapeOptions {
  shape: 'steps' | 'diamond' | 'heart' | 'triangle' | 'wave';
  size: number;
  repeat: boolean;
}

// Rows contain the occupied columns, in reading order. The two lobes of the
// heart share a row so the input flows across the gap without restarting.
function pattern(shape: ShapeOptions['shape'], size: number): number[][] {
  const rows: number[][] = [];
  const half = (size - 1) / 2;
  const run = (start: number, count: number) => Array.from({ length: count }, (_, i) => start + i);
  const centered = (inset: number) => run(inset, size - 2 * inset);
  switch (shape) {
    case 'triangle':
    case 'diamond':
      for (let i = half; i >= 0; i--) rows.push(centered(i));
      if (shape === 'diamond') for (let i = 1; i <= half; i++) rows.push(centered(i));
      break;
    case 'heart': {
      const depth = Math.round(size / 6);
      for (let i = depth; i > 0; i--) {
        const inset = Math.max(1, Math.round(i * i / depth));
        const lobe = half + 1 - i - inset;
        rows.push([...run(inset, lobe), ...run(half + i, lobe)]);
      }
      for (let i = 0; i < Math.round(size / 5); i++) rows.push(centered(0));
      for (let i = 1; i <= half; i++) rows.push(centered(i));
      break;
    }
    case 'steps': {
      const step = Math.ceil(size / 6);
      for (let i = 0; i < size; i += step) rows.push(run(i, Math.min(step, size - i)));
      break;
    }
    case 'wave': {
      const stroke = Math.ceil(size / 5);
      const amplitude = (size - stroke) / 2;
      const period = 4 * Math.ceil(size / 4);
      for (let i = 0; i <= period; i++) {
        rows.push(run(Math.round(amplitude * (1 + Math.sin(2 * Math.PI * i / period))), stroke));
      }
      break;
    }
  }
  return rows;
}

/** Each source line starts a new shape. Only the last shape on each line may need filling. */
export function shapeText(text: string, options: ShapeOptions, measure: (s: string) => number): string {
  if (!text) return '';
  if (text.length > MAX_LAYOUT_INPUT) throw new RangeError();
  const width = Number.isFinite(options.size) ? Math.max(5, Math.min(31, Math.round(options.size))) : 13;
  const rows = pattern(options.shape, width % 2 ? width : width + 1);
  const repeat = options.repeat ?? true;
  const em = measure('人');
  const spaces = ['　', ' ', '\u200a'].map(char => ({ char, advance: measure(char) }))
    .filter(({ advance }) => advance > 0 && Number.isFinite(advance))
    .sort((a, b) => b.advance - a.advance);
  if (!(em > 0 && Number.isFinite(em)) || !spaces.length || !rows.length) throw new RangeError();

  let output = '';
  function append(value: string): void {
    if (output.length + value.length > MAX_LAYOUT_OUTPUT) throw new RangeError();
    output += value;
  }

  // Aim for absolute column centres. Rounding each gap independently causes
  // visible drift across a long row of mixed narrow Latin and wide CJK glyphs.
  function pad(distance: number): number {
    let used = 0;
    for (const { char, advance } of spaces) {
      const count = advance === spaces.at(-1)!.advance
        ? Math.round((distance - used) / advance)
        : Math.floor((distance - used) / advance);
      if (count <= 0) continue;
      if (count > MAX_LAYOUT_OUTPUT - output.length) throw new RangeError();
      append(char.repeat(count));
      used += count * advance;
    }
    return used;
  }

  const lines = layoutLines(text, '　　');
  for (const [index, line] of lines.entries()) {
    if (index) append('\n');
    const glyphs = graphemes(line);
    const advances = glyphs.map(measure);
    const cell = advances.reduce((largest, value) => Math.max(largest, value), em);
    if (!Number.isFinite(cell)) throw new RangeError();
    let cursor = 0;
    while (cursor < glyphs.length) {
      if (cursor) append('\n\n');
      for (const [y, row] of rows.entries()) {
        if (!repeat && cursor >= glyphs.length) break;
        if (y) append('\n');
        let x = 0;
        for (const column of row) {
          if (!repeat && cursor >= glyphs.length) break;
          const i = cursor++ % glyphs.length;
          const advance = advances[i]!;
          x += pad(column * cell + (cell - advance) / 2 - x);
          append(glyphs[i]!);
          x += advance;
        }
      }
    }
  }
  return output;
}
