import { blockDensity, gridRows, sampleRows } from './blocks.js';
import { graphemes } from '../core/unicode.js';
import { automaticRows, densityLookup, frameBudget, mapPixels } from './processing.js';

export type ArtSettings = {
  columns: number;
  rows: number | null;
  font: string;
  characters: string;
  extra: string;
  exclude: string;
  exposure: number;
  gamma: number;
  contrast: number;
  highlights: number;
  shadows: number;
  edges: number;
  invert: boolean;
  color: boolean;
  background: 'light' | 'dark';
};

export interface ArtResult {
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  fontSize: number;
  font: string;
  glyphs: string[];
  indices: Uint16Array;
  colors: Uint8ClampedArray | null;
  background: 'light' | 'dark';
}

export const MAX_GLYPHS = 512;
export const MAX_COLUMNS = 320;
export const MAX_ROWS = 240;
export const FONT_SIZE = 32;
const SCRATCH_SIDE = 96;

export class ArtError extends Error {
  constructor(readonly code: 'few' | 'many' | 'tall' | 'flat' | 'textLimit' | 'missingSourceFont', readonly requiredRows?: number) {
    super(code);
    this.name = 'ArtError';
  }
}

export function characterSet(characters: string, extra: string, exclude: string): string[] {
  const blocked = new Set(graphemes(exclude).map(glyph => glyph.normalize('NFC')));
  const result: string[] = [];
  for (const text of [characters, extra]) {
    for (const glyph of graphemes(text)) {
      if (/[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029]/u.test(glyph) || /^\p{Default_Ignorable_Code_Point}+$/u.test(glyph)) continue;
      const key = glyph.normalize('NFC');
      if (blocked.has(key)) continue;
      blocked.add(key);
      result.push(glyph);
    }
  }
  return result;
}

interface GlyphMetrics {
  width: number;
  height: number;
  ink: number;
}

const fontCache = new Map<string, Map<string, GlyphMetrics>>();

function canvasContext(width: number, height: number, willReadFrequently = true): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently });
  if (!context) throw new Error('Canvas 2D context unavailable');
  return context;
}

function measureGlyph(ctx: CanvasRenderingContext2D, glyph: string): GlyphMetrics {
  const metrics = ctx.measureText(glyph);
  const density = blockDensity(glyph);
  // Extended Unicode blocks can fall back to a missing-glyph box. Use the
  // selected font's cell dimensions and the actual filled area instead.
  if (density !== undefined) return {width:Math.ceil(ctx.measureText('0').width),height:FONT_SIZE,ink:0};
  const inkWidth = 2 * Math.max(metrics.actualBoundingBoxLeft, metrics.actualBoundingBoxRight);
  const inkHeight = 2 * Math.max(metrics.actualBoundingBoxAscent, metrics.actualBoundingBoxDescent);
  // Block elements tile at their ink height. Text line spacing would leave a stripe between every row.
  const block = /^[\u2580-\u259f]$/u.test(glyph);
  const width = Math.ceil(Math.max(1, metrics.width, block ? 0 : inkWidth + 1));
  const height = /^\s$/u.test(glyph) ? 1 : block
    ? Math.ceil(Math.max(FONT_SIZE, metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent))
    : Math.ceil(Math.max(FONT_SIZE * 1.2, inkHeight + 1, metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent || 0));

  // Fit unusually wide or tall clusters into the scratch canvas and undo the scale when counting ink.
  const scale = Math.min(1, (SCRATCH_SIDE - 4) / Math.max(inkWidth, inkHeight));
  const sampleWidth = Math.min(SCRATCH_SIDE, Math.ceil(inkWidth * scale) + 4);
  const sampleHeight = Math.min(SCRATCH_SIDE, Math.ceil(inkHeight * scale) + 4);
  ctx.clearRect(0, 0, sampleWidth, sampleHeight);
  ctx.setTransform(scale, 0, 0, scale, sampleWidth / 2, sampleHeight / 2);
  ctx.fillText(glyph, 0, 0);
  ctx.resetTransform();
  const pixels = ctx.getImageData(0, 0, sampleWidth, sampleHeight).data;
  let alpha = 0;
  for (let index = 3; index < pixels.length; index += 4) alpha += pixels[index]!;
  return { width, height, ink: alpha / (255 * scale ** 2) };
}

async function measureFont(font: string, glyphs: readonly string[], signal: AbortSignal): Promise<GlyphMetrics[]> {
  const cached = fontCache.get(font) ?? new Map<string, GlyphMetrics>();
  fontCache.delete(font);
  fontCache.set(font, cached);
  if (fontCache.size > 4) fontCache.delete(fontCache.keys().next().value!);

  const measured: GlyphMetrics[] = [];
  const checkpoint = frameBudget(signal);
  let context: CanvasRenderingContext2D | undefined;
  for (const glyph of glyphs) {
    const pause = checkpoint();
    if (pause) await pause;
    let metrics = cached.get(glyph);
    if (!metrics) {
      if (!context) {
        context = canvasContext(SCRATCH_SIDE, SCRATCH_SIDE);
        context.font = `${FONT_SIZE}px ${font}`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.direction = 'ltr';
      }
      metrics = measureGlyph(context, glyph);
      cached.set(glyph, metrics);
      if (cached.size > MAX_GLYPHS * 2) cached.delete(cached.keys().next().value!);
    }
    measured.push(metrics);
  }
  return measured;
}

async function sampleImage(source: HTMLCanvasElement, columns: number, rows: number, signal: AbortSignal): Promise<Uint8ClampedArray> {
  const checkpoint = frameBudget(signal);
  let image = source;
  // Limit each reduction so a small output cell still represents its full region of the source.
  while (image.width > 2 * columns || image.height > 2 * rows) {
    const width = Math.max(Math.min(columns, image.width), Math.ceil(image.width / 2));
    const height = Math.max(Math.min(rows, image.height), Math.ceil(image.height / 2));
    const stage = canvasContext(width, height, false);
    stage.drawImage(image, 0, 0, width, height);
    image = stage.canvas;
    const pause = checkpoint();
    if (pause) await pause;
  }
  const context = canvasContext(columns, rows);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, columns, rows);
  return context.getImageData(0, 0, columns, rows).data;
}

// Both image luminance and text stroke coverage address this same measured character set.
export async function preparePalette(settings: ArtSettings, signal: AbortSignal) {
  signal.throwIfAborted();
  const glyphs = characterSet(settings.characters, settings.extra, settings.exclude);
  if (glyphs.length < 2) throw new ArtError('few');
  if (glyphs.length > MAX_GLYPHS) throw new ArtError('many');

  const measured = await measureFont(settings.font, glyphs, signal);
  signal.throwIfAborted();
  const cellWidth = Math.max(...measured.map(glyph => glyph.width));
  const cellHeight = Math.max(...measured.map(glyph => glyph.height));
  const lookup = densityLookup(measured.map((glyph,i) => blockDensity(glyphs[i]!) ?? glyph.ink / (cellWidth * cellHeight)));
  if (!lookup) throw new ArtError('flat');
  return { glyphs, cellWidth, cellHeight, lookup };
}

export async function convert(source: HTMLCanvasElement, settings: ArtSettings, signal: AbortSignal): Promise<ArtResult> {
  const { glyphs, cellWidth, cellHeight, lookup } = await preparePalette(settings, signal);
  const columns = Math.round(settings.columns);
  if (!Number.isInteger(columns) || columns < 1 || columns > MAX_COLUMNS) throw new RangeError('Invalid art columns');
  if (!source.width || !source.height) throw new RangeError('Empty art source');

  const rows = settings.rows === null
    ? automaticRows(source.width, source.height, columns, cellWidth, cellHeight)
    : Math.round(settings.rows);
  if (rows > MAX_ROWS) throw new ArtError('tall', rows);
  if (!Number.isInteger(rows) || rows < 1) throw new RangeError('Invalid art rows');

  const grid = gridRows(glyphs);
  const pixels = await sampleImage(source, grid ? columns*2 : columns, rows*(sampleRows(grid)||1), signal);
  const { indices, colors } = await mapPixels(pixels, columns, rows, settings, lookup, signal, grid);
  return { columns, rows, cellWidth, cellHeight, fontSize: FONT_SIZE, font: settings.font, glyphs, indices, colors, background: settings.background };
}
