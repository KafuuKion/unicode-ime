import { gridRows, reverseBlock } from './blocks.js';
import { ArtError, FONT_SIZE, preparePalette, type ArtResult, type ArtSettings } from './engine.js';
import { textMask, type MaskOptions, type TextMask, type WrapInfo } from './textMask.js';

export interface TextOptions extends MaskOptions {
  color: string;
}

export function fillMask(mask: TextMask, invert: boolean, lookup: Uint16Array): Uint16Array {
  const { coverage, columns } = mask;
  const indices = new Uint16Array(coverage.length);
  // Grade the edges of pixel lettering. Isolated dots stay visible with a two-tone palette.
  const binary = coverage.every(v => v === 0 || v === 1);
  for (let i = 0; i < coverage.length; i++) {
    let tone = invert ? 1 - coverage[i]! : coverage[i]!;
    if (binary && tone) {
      let neighbours = 0;
      for (const n of [i-columns, i+columns, i%columns ? i-1 : -1, (i+1)%columns ? i+1 : -1]) {
        if (coverage[n] === (invert ? 0 : 1)) neighbours++;
      }
      tone = .55 + .45 * neighbours / 4;
    }
    indices[i] = lookup[Math.round(tone * (lookup.length - 1))]!;
  }
  return indices;
}

export async function convertText(text: string, settings: ArtSettings, options: TextOptions, signal: AbortSignal, report?: (info: WrapInfo) => void): Promise<ArtResult> {
  const { glyphs, cellWidth, cellHeight, lookup } = await preparePalette(settings, signal);
  const grid = gridRows(glyphs);
  const mask = await textMask(text, options, cellHeight / cellWidth, signal, report, grid);
  signal.throwIfAborted();
  const indices = mask.blocks
    ? Uint16Array.from(mask.blocks, index => settings.invert ? reverseBlock(grid,index) : index)
    : fillMask(mask, settings.invert, lookup);
  let units = 0;
  for (const i of indices) {
    units += glyphs[i]!.length;
    if (units > 1048576) throw new ArtError('textLimit');
  }
  const colors = settings.color ? new Uint8ClampedArray(indices.length * 3) : null;
  if (colors) {
    const rgb = Number.parseInt(options.color.slice(1), 16);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = rgb >> 16;
      colors[i+1] = (rgb >> 8) & 255;
      colors[i+2] = rgb & 255;
    }
  }
  return {
    columns: mask.columns, rows: mask.rows, cellWidth, cellHeight, fontSize: FONT_SIZE,
    font: settings.font, glyphs, indices, colors, background:settings.background,
  };
}
