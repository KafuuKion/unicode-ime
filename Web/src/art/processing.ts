import { blockIndex, sampleRows } from './blocks.js';
import type { ArtSettings } from './engine.js';

const LEVELS = 2048;
const luminance = (red: number, green: number, blue: number): number =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;
const unit = (value: number): number => Math.max(0, Math.min(1, value));

export function automaticRows(width: number, height: number, columns: number, cellWidth: number, cellHeight: number): number {
  return Math.max(1, Math.round(height / width * columns * cellWidth / cellHeight));
}

/** Maps each tone to the nearest measured ink density. Coverage limits describe the active glyph set. */
export function densityLookup(coverage: readonly number[]): Uint16Array | null {
  const ordered = coverage.map((density, index) => ({ density, index }))
    .sort((first, second) => first.density - second.density)
    .filter((glyph, index, sorted) => glyph.density !== sorted[index - 1]?.density);
  if (ordered.length < 2) return null;
  const mostInk = ordered[ordered.length - 1]!.density;
  const leastInk = ordered[0]!.density;

  let best = 0;
  const lookup = new Uint16Array(LEVELS + 1);
  for (let level = 0; level <= LEVELS; level++) {
    const density = leastInk + (mostInk - leastInk) * level / LEVELS;
    while (best + 1 < ordered.length && ordered[best + 1]!.density <= density) best++;
    const next = ordered[best + 1];
    const current = ordered[best]!;
    lookup[level] = next && next.density - density < density - current.density ? next.index : current.index;
  }
  return lookup;
}

function toneCurve(settings: ArtSettings): Float32Array {
  const exposure = 2 ** settings.exposure;
  const gamma = 1 / settings.gamma;
  const contrast = 2 ** (settings.contrast / 50);
  const shadows = 2 * settings.shadows / 100;
  const highlights = 2 * settings.highlights / 100;
  const curve = new Float32Array(LEVELS + 1);
  for (let level = 0; level <= LEVELS; level++) {
    const exposed = unit(level / LEVELS * exposure) ** gamma;
    const contrasted = unit(0.5 + (exposed - 0.5) * contrast);
    const inverse = 1 - contrasted;
    curve[level] = unit(contrasted + contrasted * inverse * (shadows * inverse ** 2 + highlights * contrasted ** 2));
  }
  return curve;
}

function sobel(tones: Float32Array, columns: number, rows: number, x: number, y: number): number {
  const north = Math.max(0, y - 1) * columns;
  const center = y * columns;
  const south = Math.min(rows - 1, y + 1) * columns;
  const west = Math.max(0, x - 1);
  const east = Math.min(columns - 1, x + 1);
  const topLeft = tones[north + west]!;
  const topRight = tones[north + east]!;
  const bottomLeft = tones[south + west]!;
  const bottomRight = tones[south + east]!;
  const horizontal = topRight - topLeft + 2 * (tones[center + east]! - tones[center + west]!) + bottomRight - bottomLeft;
  const vertical = bottomLeft - topLeft + 2 * (tones[south + x]! - tones[north + x]!) + bottomRight - topRight;
  return unit(Math.hypot(horizontal, vertical) / 4);
}

/** Gives the JS event loop a chance to paint and handle input after a bounded amount of work. */
export function frameBudget(signal: AbortSignal): () => Promise<void> | undefined {
  let deadline = performance.now() + 8;
  return () => {
    signal.throwIfAborted();
    if (performance.now() < deadline) return;
    return new Promise<void>(resolve => setTimeout(resolve, 0)).then(() => {
      signal.throwIfAborted();
      deadline = performance.now() + 8;
    });
  };
}

function colorInk(rgb: Uint8ClampedArray, index: number, red: number, green: number, blue: number, light: boolean): number {
  const redInk = light ? 1 - red : red;
  const greenInk = light ? 1 - green : green;
  const blueInk = light ? 1 - blue : blue;
  const peak = Math.max(redInk, greenInk, blueInk);
  const intensity = peak ? luminance(redInk, greenInk, blueInk) / peak : 1;
  // Lift low-contrast hues just enough to stay visible. Density handles the remaining lightness.
  const minimumIntensity = 0.4;
  const lift = intensity < minimumIntensity ? (minimumIntensity - intensity) / (1 - intensity) : 0;
  const inkScale = peak ? (1 - lift) / peak : 0;
  const neutral = peak ? lift : 1;
  const surface = light ? 1 : 0;
  const direction = light ? -1 : 1;
  rgb[index] = Math.round(255 * (surface + direction * (neutral + redInk * inkScale)));
  rgb[index + 1] = Math.round(255 * (surface + direction * (neutral + greenInk * inkScale)));
  rgb[index + 2] = Math.round(255 * (surface + direction * (neutral + blueInk * inkScale)));
  return Math.max(minimumIntensity, intensity);
}

export async function mapPixels(pixels: Uint8ClampedArray, columns: number, rows: number, settings: ArtSettings,
  lookup: Uint16Array, signal: AbortSignal, grid = 0): Promise<{ indices: Uint16Array; colors: Uint8ClampedArray | null }> {
  if (grid) {
    const height = sampleRows(grid);
    const width = columns * 2;
    const levels = Uint16Array.from({length:LEVELS+1},(_,i)=>i);
    const fine = await mapPixels(pixels,width,rows*height,settings,levels,signal);
    const indices = new Uint16Array(columns*rows);
    const colors = fine.colors ? new Uint8ClampedArray(indices.length*3) : null;
    const samples = new Float32Array(2*height);
    const checkpoint = frameBudget(signal);
    for (let y=0;y<rows;y++) {
      const pause = checkpoint();
      if (pause) await pause;
      for (let x=0;x<columns;x++) {
        let r=0, g=0, b=0, weight=0;
        for (let k=0;k<samples.length;k++) {
          const i=(y*height+(k>>1))*width+x*2+(k&1);
          const tone = samples[k] = fine.indices[i]! / LEVELS;
          if (fine.colors) {
            r+=tone*fine.colors[i*3]!;
            g+=tone*fine.colors[i*3+1]!;
            b+=tone*fine.colors[i*3+2]!;
            weight+=tone;
          }
        }
        const dest = y*columns+x;
        indices[dest] = blockIndex(samples,grid);
        if (colors && weight) colors.set([r/weight,g/weight,b/weight],dest*3);
      }
    }
    return {indices,colors};
  }
  const light = settings.background === 'light';
  const reverseDensity = light !== settings.invert;
  const length = columns * rows;
  const curve = toneCurve(settings);
  const checkpoint = frameBudget(signal);
  const tones = new Float32Array(length);
  const colors = settings.color ? new Uint8ClampedArray(length * 3) : null;
  const colorIntensity = settings.color ? new Float32Array(length) : null;

  for (let row = 0; row < rows; row++) {
    const pause = checkpoint();
    if (pause) await pause;
    const end = (row + 1) * columns;
    for (let point = row * columns; point < end; point++) {
      const offset = point * 4;
      const red = pixels[offset]! / 255;
      const green = pixels[offset + 1]! / 255;
      const blue = pixels[offset + 2]! / 255;
      const alpha = pixels[offset + 3]! / 255;
      const corrected = curve[Math.round(luminance(red, green, blue) * LEVELS)]!;
      // At zero alpha the background remains visible under all tone and polarity settings.
      tones[point] = (reverseDensity ? 1 - corrected : corrected) * alpha;
      if (colors && colorIntensity) colorIntensity[point] = colorInk(colors, point * 3, red, green, blue, light);
    }
  }

  const strength = settings.edges / 100;
  const indices = new Uint16Array(length);
  for (let row = 0; row < rows; row++) {
    const pause = checkpoint();
    if (pause) await pause;
    const start = row * columns;
    for (let column = 0; column < columns; column++) {
      const point = start + column;
      const base = tones[point]!;
      const edge = strength ? strength * sobel(tones, columns, rows, column, row) : 0;
      const tone = base + (1 - base) * edge;
      const density = colorIntensity ? unit(tone / colorIntensity[point]!) : tone;
      indices[point] = lookup[Math.round(density * LEVELS)]!;
    }
  }
  return { indices, colors };
}
