import type { Face } from './library.js';

export interface Row {
  start: number;
  end: number;
  top: number;
  height: number;
}
export const gap = 10;

export function edgeDepth(distance: number, height: number): number {
  return distance > 0 ? Math.min(32, height / 5) : 0;
}

// Rows can contain a single wide drawing. Keep whitespace intact and reserve space for the
// tallest face before painting, so the scroll position never shifts as new rows mount.
export function layout(faces: readonly Face[], width: number): Row[] {
  const columns = Math.max(1, Math.min(4, Math.floor((width + gap) / 150)));
  const rows: Row[] = [];
  let top = 0;
  for (let start = 0; start < faces.length;) {
    let lines = 1, end = start, limit = columns;
    while (end < faces.length && end - start < limit) {
      const face = faces[end]!;
      const chars = face.lines === 1 ? face.text.length : Math.max(...face.text.split('\n').map(s => s.length));
      const fit = Math.max(1, Math.floor((width + gap) / (chars * 9 + 28)));
      if (fit <= end - start) break;
      limit = Math.min(limit, fit);
      lines = Math.max(lines, face.lines);
      end++;
    }
    const height = lines === 1 ? 94 : 64 + lines * 21;
    rows.push({ start, end, top, height });
    start = end;
    top += height + gap;
  }
  return rows;
}

export function locate(rows: Row[], value: number, by: 'top' | 'start' = 'top'): number {
  let lo = 0, hi = rows.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid]![by] <= value) lo = mid;
    else hi = mid;
  }
  return lo;
}
