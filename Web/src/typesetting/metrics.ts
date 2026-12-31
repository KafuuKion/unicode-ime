import type { Measure } from '../core/frame.js';

export function frameMeasure(font: string): Measure {
  const context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!context) {
    // Approximate a two-column CJK font when canvas is unavailable.
    return text => Array.from(text).reduce((n, g) => n + (g.charCodeAt(0) < 128 ? 9 : 18), 0);
  }
  context.font = '18px ' + font;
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
