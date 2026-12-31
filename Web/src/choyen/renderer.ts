// Color stops and stroke widths adapted from yurafuca/5000choyen (see NOTICE.txt).
// Coordinates are relative to a 100px type baseline. Paint from the outside in.
type Gradient = readonly (readonly [number, string])[];
type Layer = readonly [width: number, paint: string | Gradient, x?: number, y?: number, end?: number];
export type Style = 'red' | 'silver';

const chrome: Gradient = [[.75, '#373a3b'], [.85, '#19141f'], [.91, '#f0f0f0'], [.95, '#a6afc2'], [1, '#323232']];
const ruby: Gradient = [[.5, '#7b0000'], [.51, '#f00000'], [1, '#050000']];
const layers: Record<Style, readonly Layer[]> = {
  red: [
    [22, '#000', 4, 4],
    [20, [[0, '#000f24'], [.1, '#fff'], [.18, '#373a3b'], [.25, '#373a3b'], [.5, '#c8c8c8'], ...chrome], 4, 4, 22],
    [16, '#000'],
    [10, [[0, '#fdf100'], [.25, '#f5fdbb'], [.4, '#fff'], [.75, '#fddb09'], [.9, '#7f3500'], [1, '#f3c40b']]],
    [6, '#000', 2, -3],
    [6, '#fff', 0, -3],
    [4, [[0, '#ff6400'], ...ruby], 0, -3],
    [0, [[0, '#e60000'], ...ruby], 0, -3],
  ],
  silver: [
    [22, '#000', 5, 2],
    [19, [[0, '#000f24'], [.25, '#fafafa'], [.5, '#969696'], ...chrome], 5, 2, 18],
    [17, '#10193a'],
    [8, '#ddd'],
    [7, [[0, '#10193a'], [.03, '#fff'], [.08, '#10193a'], [1, '#10193a']]],
    [0, [[0, '#f5f6f8'], [.15, '#fff'], [.35, '#c3d5dc'], [.5, '#a0bec9'], [.52, '#c4d7de'], [1, '#fff']], 0, -3],
  ],
};
const fonts = {
  red: '900 100px ChoyenSans, "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif',
  silver: '900 100px ChoyenSerif, "Noto Serif CJK SC", "Songti SC", SimSun, serif',
};
const skew = .45;
const margin = 20;
export const initialRange = 1000;

interface Bounds { left: number; top: number; right: number; bottom: number }
interface Row extends Bounds { image: HTMLCanvasElement | HTMLImageElement }

export function textBounds(m: Pick<TextMetrics, 'actualBoundingBoxLeft' | 'actualBoundingBoxRight' |
  'actualBoundingBoxAscent' | 'actualBoundingBoxDescent'>): Bounds {
  const ascent = m.actualBoundingBoxAscent, descent = m.actualBoundingBoxDescent;
  return {
    left: Math.floor(-m.actualBoundingBoxLeft - skew * descent) - margin,
    right: Math.ceil(m.actualBoundingBoxRight + skew * ascent) + margin,
    top: -Math.ceil(ascent) - margin, bottom: Math.ceil(descent) + margin,
  };
}

// At each end the lower line can move completely past the upper one.
// Use ink bounds, including overhangs, before any export downscaling.
export function offsetRange(red: Bounds, silver: Bounds) {
  return {
    min: Math.min(-initialRange, red.left - silver.right),
    max: Math.max(initialRange, red.right - silver.left),
  };
}

// A row on its own has no reserved space for the other row or its offset.
export function layout(red: Bounds | null, silver: Bounds | null, offset: number) {
  if (!red && !silver) return null;
  const x = red && silver ? offset : 0;
  const y = red && silver ? Math.max(130, red.bottom - silver.top - 2 * margin + 28) : 0;
  const left = Math.min(red?.left ?? Infinity, (silver?.left ?? Infinity) + x);
  const right = Math.max(red?.right ?? -Infinity, (silver?.right ?? -Infinity) + x);
  const top = Math.min(red?.top ?? Infinity, (silver?.top ?? Infinity) + y);
  const bottom = Math.max(red?.bottom ?? -Infinity, (silver?.bottom ?? -Infinity) + y);
  const width = right - left, height = bottom - top;
  const range = red && silver ? offsetRange(red, silver) : null;
  return { left, top, width, height, x, y, range, scale: Math.min(2, 8192 / width, 1536 / height) };
}

function paintRow(style: Style, value: string): Row | null {
  if (!value.trim()) return null;
  const image = document.createElement('canvas');
  const ctx = image.getContext('2d')!;
  ctx.font = fonts[style];
  ctx.textAlign = 'left';
  const bounds = textBounds(ctx.measureText(value));
  const { left, right, top, bottom } = bounds;
  const scale = Math.min(2, 8192 / (right - left), 1536 / (bottom - top));
  image.width = Math.ceil((right - left) * scale);
  image.height = Math.ceil((bottom - top) * scale);
  ctx.setTransform(scale, 0, -skew * scale, scale, -left * scale, -top * scale);
  ctx.font = fonts[style];
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  for (const [width, paint, x = 0, y = 0, end = 0] of layers[style]) {
    let ink: string | CanvasGradient;
    if (typeof paint === 'string') ink = paint;
    else {
      ink = ctx.createLinearGradient(0, end === 22 ? -76 : -80, 0, end);
      for (const [position, color] of paint) ink.addColorStop(position, color);
    }
    if (width) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.strokeText(value, x, y);
    } else {
      ctx.fillStyle = ink;
      ctx.fillText(value, x, y);
    }
  }
  return { ...bounds, image };
}

export class Renderer {
  private readonly cache = new Map<Style, { value: string; row: Row | null }>();

  private row(style: Style, value: string): Row | null {
    const cached = this.cache.get(style);
    if (cached?.value === value) return cached.row;
    const row = paintRow(style, value);
    this.cache.set(style, { value, row });
    return row;
  }

  draw(canvas: HTMLCanvasElement, upper: string, lower: string | HTMLImageElement, offset: number, white: boolean) {
    const red = this.row('red', upper);
    const silver = typeof lower === 'string' ? this.row('silver', lower.replaceAll('！', '!'))
      : { image: lower, left: -8, right: lower.naturalWidth + 8, top: -106, bottom: lower.naturalHeight - 90 };
    const box = layout(red, silver, offset);
    if (!box) return null;
    const { width, height, scale, left, top } = box;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d')!;
    if (white) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.scale(canvas.width / width, canvas.height / height);
    ctx.translate(-left, -top);
    if (red) ctx.drawImage(red.image, red.left, red.top, red.right - red.left, red.bottom - red.top);
    if (silver) {
      if (typeof lower === 'string') ctx.drawImage(silver.image, box.x + silver.left, box.y + silver.top,
        silver.right - silver.left, silver.bottom - silver.top);
      else ctx.drawImage(lower, box.x, box.y - 98);
    }
    return box;
  }
}
