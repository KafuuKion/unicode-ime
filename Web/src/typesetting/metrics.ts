import type { Measure } from '../core/frame.js';

export function frameMeasure(font: string, size = 18): Measure {
  const context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!context) {
    // Approximate a two-column CJK font when canvas is unavailable.
    return text => Array.from(text).reduce((n, g) => n + (g.charCodeAt(0) < 128 ? 9 : 18), 0);
  }
  context.font = size + 'px ' + font;
  context.fontKerning = 'none';
  const cache = new Map<string, number>();
  return text => {
    const known = cache.get(text);
    if (known !== undefined) return known;
    const width = context.measureText(text).width;
    cache.set(text, width);
    return width;
  };
}

// Sample roughly square glyphs even when the chosen ink is narrower than one em.
export function glyphRaster(aspect: number): (text: string, height: number) => string[] | null {
  let ctx: CanvasRenderingContext2D | null = null;
  return (text, height) => {
    if (typeof document === 'undefined') return null;
    const width = Math.max(1, Math.min(32, Math.round(height * aspect)));
    if (!ctx) {
      const canvas = document.createElement('canvas');
      canvas.width = width * 4;
      canvas.height = height * 4;
      ctx = canvas.getContext('2d', { willReadFrequently:true });
      if (!ctx) return null;
      ctx.scale(width / height, 1);
      ctx.font = '500 ' + height * 3.8 + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }
    const side = height * 4;
    ctx.clearRect(0,0,side,side);
    ctx.fillText(text,side/2,side/2,side);
    const pixels = ctx.getImageData(0,0,width*4,side).data;
    const rows: string[] = [];
    for (let y = 0; y < height; y++) {
      let row = '';
      for (let x = 0; x < width; x++) {
        let alpha = 0;
        for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
          alpha += pixels[((4*y+dy)*width*4 + 4*x+dx)*4+3]!;
        }
        row += alpha > 16 * 255 * .36 ? '1' : '0';
      }
      rows.push(row);
    }
    return rows;
  };
}
