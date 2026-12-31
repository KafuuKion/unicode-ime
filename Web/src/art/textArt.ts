import { graphemes } from '../core/unicode.js';
import { ArtError, characterSet, FONT_SIZE, MAX_GLYPHS, measureFont, type ArtResult, type ArtSettings } from './engine.js';
import { densityLookup } from './processing.js';
import { textMask, type MaskOptions, type TextMask } from './textMask.js';

export type Fill = 'single' | 'cycle' | 'random' | 'density';
export interface TextOptions extends MaskOptions {
  fill: Fill;
  ink: string;
  seed: number;
  color: string;
}

// Spaces are reserved for the background. A cycle keeps repeated letters in words like HELLO.
export function textGlyphs(settings: Pick<ArtSettings, 'characters'|'extra'|'exclude'>, options: Pick<TextOptions, 'ink'|'fill'>): string[] {
  if (options.fill === 'single') return characterSet(options.ink, '', '').filter(g => g.trim()).slice(0, 1);
  const glyphs = characterSet(settings.characters, settings.extra, settings.exclude).filter(g => g.trim());
  if (options.fill !== 'cycle') return glyphs;
  const allowed = new Map(glyphs.map(g => [g.normalize('NFC'), g]));
  return [...graphemes(settings.characters), ...graphemes(settings.extra)]
    .flatMap(g => allowed.get(g.normalize('NFC')) ?? []);
}

export function fillMask(mask: TextMask, mode: Fill, seed: number, invert: boolean,
  densities: readonly number[], cycle: readonly number[]): Uint16Array {
  const { coverage } = mask;
  const indices = new Uint16Array(coverage.length);
  const lookup = mode === 'density' ? densityLookup([0, ...densities]) : null;
  if (mode === 'density' && !lookup) throw new ArtError('flat');
  // Pixel lettering has no antialiasing. Use the neighbours of each inked pixel to grade
  // the edges in density mode without filling any of the outside cells.
  const binary = lookup && coverage.every(v => v === 0 || v === 1);
  const w = mask.columns;
  let cursor = 0;
  for (let i = 0; i < coverage.length; i++) {
    let tone = invert ? 1 - coverage[i]! : coverage[i]!;
    if (binary && tone) {
      let neighbours = 0;
      for (const n of [i-w,i+w,i%w ? i-1 : -1,(i+1)%w ? i+1 : -1]) {
        if (coverage[n] === (invert ? 0 : 1)) neighbours++;
      }
      tone = .4 + .15 * neighbours;
    }
    if (lookup) indices[i] = lookup[Math.round(tone * (lookup.length - 1))]!;
    else if (tone >= .35) {
      if (mode === 'cycle') indices[i] = cycle[cursor++ % cycle.length]!;
      else if (mode === 'random') {
        // Hold the pattern steady across color changes, preview, and export.
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        indices[i] = 1 + Math.floor((seed / 4294967296) * densities.length);
      } else indices[i] = 1;
    }
  }
  return indices;
}

export async function convertText(text: string, settings: ArtSettings, options: TextOptions, signal: AbortSignal): Promise<ArtResult> {
  signal.throwIfAborted();
  const pool = textGlyphs(settings, options);
  const glyphs = [...new Set(pool)];
  if (!glyphs.length) throw new ArtError('emptySet');
  if (glyphs.length > MAX_GLYPHS) throw new ArtError('many');
  const measured = await measureFont(settings.font, glyphs, signal);
  const cellWidth = Math.max(...measured.map(g => g.width));
  const cellHeight = Math.max(...measured.map(g => g.height));
  const lookup = new Map(glyphs.map((g, i) => [g, i + 1]));
  const mask = await textMask(text, options, cellHeight / cellWidth, signal);
  signal.throwIfAborted();
  const indices = fillMask(mask, options.fill, options.seed, settings.invert, measured.map(g=>g.ink), pool.map(g=>lookup.get(g)!));
  let units = 0;
  for (const i of indices) {
    units += i ? glyphs[i - 1]!.length : 1;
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
  const blank = cellWidth >= FONT_SIZE * .9 ? '　' : ' ';
  return {
    columns: mask.columns, rows: mask.rows, cellWidth, cellHeight, fontSize: FONT_SIZE,
    font: settings.font, glyphs:[blank, ...glyphs], indices, colors, background:settings.background,
  };
}
