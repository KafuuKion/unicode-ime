import { element, paintSlider, slider } from '../ui/dom.js';
import type { Face } from './library.js';
import { edgeDepth, layout, locate, type Row } from './rows.js';

export class FaceGrid {
  readonly frame = element('div', 'kao-frame');
  readonly viewport = element('div', 'kao-viewport');
  readonly seek = slider(0, 1);
  readonly position = element('button', 'kao-position');
  private readonly rangeStart = document.createTextNode('');
  private readonly rangeEnd = element('span', 'kao-end');
  private readonly rangeTotal = document.createTextNode('');
  private readonly edges = element('div', 'kao-edges');
  private fadeTop = 0;
  private fadeBottom = 0;
  private readonly canvas = element('div', 'kao-canvas');
  private readonly mounted = new Map<number, HTMLElement>();
  private rows: Row[] = [];
  private faces: Face[] = [];
  private width = 0;
  private readonly bookmarks = new Map<string, number>();
  private key = '';
  private first = 0;
  private active = 0;
  private painted = '';

  constructor(private readonly card: (face: Face) => HTMLElement) {
    const label = element('span');
    label.append(this.rangeStart, this.rangeEnd, this.rangeTotal);
    this.position.append(label);
    this.viewport.append(this.canvas);
    this.edges.setAttribute('aria-hidden', 'true');
    this.frame.append(this.viewport, this.edges);
    this.viewport.setAttribute('role', 'list');
    // Update the virtual window in the scroll event itself. Waiting another frame
    // can leave a large jump outside the buffered rows for one paint.
    this.viewport.addEventListener('scroll', () => this.paint(), { passive: true });
    this.seek.addEventListener('input', () => {
      const row = Number(this.seek.value);
      this.viewport.scrollTop = row >= Number(this.seek.max) ? this.viewport.scrollHeight : this.rows[row]?.top ?? 0;
      this.paint();
    });
    this.viewport.addEventListener('keydown', event => this.keydown(event));
    new ResizeObserver(() => {
      if (!this.viewport.clientWidth) return;
      if (this.viewport.clientWidth !== this.width) this.reflow(this.first);
      else this.paint();
    }).observe(this.viewport);
  }

  show(faces: Face[], key: string): void {
    if (this.key) {
      this.bookmarks.set(this.key, this.first);
      if (this.bookmarks.size > 80) this.bookmarks.delete(this.bookmarks.keys().next().value!);
    }
    this.key = key;
    this.faces = faces;
    const total = faces.length.toLocaleString();
    this.rangeTotal.data = ' / ' + total;
    this.position.dataset.extent = total + '-' + total + this.rangeTotal.data;
    this.position.dataset.compactExtent = total + this.rangeTotal.data;
    this.reflow(this.bookmarks.get(key) ?? 0);
  }

  private reflow(index: number): void {
    this.width = this.viewport.clientWidth;
    this.first = Math.max(0, Math.min(index, this.faces.length - 1));
    this.active = this.first;
    this.painted = '';
    this.canvas.replaceChildren();
    this.mounted.clear();
    this.rows = this.width ? layout(this.faces, this.width) : [];
    const last = this.rows.at(-1);
    this.canvas.style.height = last ? (last.top + last.height) + 'px' : '0';
    this.jump(this.first);
  }

  get count(): number { return this.faces.length; }
  get current(): number { return this.first + 1; }

  jump(index: number, focus = false): void {
    this.active = index;
    this.viewport.scrollTop = this.rows[locate(this.rows, index, 'start')]?.top ?? 0;
    this.paint();
    if (focus) {
      this.focusCard(index);
      const target = this.canvas.querySelector<HTMLElement>('[data-index="' + index + '"]');
      target?.classList.add('kao-target');
      window.setTimeout(() => target?.classList.remove('kao-target'), 1800);
    }
  }

  private focusCard(index: number, action = '.kao-copy'): void {
    this.focusable();
    this.canvas.querySelector<HTMLButtonElement>('[data-index="' + index + '"] ' + action)?.focus({ preventScroll: true });
  }

  private paint(): void {
    const height = this.viewport.clientHeight;
    if (!height || !this.rows.length) return;
    const top = this.viewport.scrollTop;
    const start = locate(this.rows, top + 12);
    const end = Math.max(start, locate(this.rows, top + height - 16));
    const bottom = this.viewport.scrollHeight - height;
    const atEnd = bottom > 0 && top >= bottom - 1;
    // A boundary may change within a row. Let CSS finish the transition
    // without changing its target on every scroll event.
    const fadeTop = bottom > 0 ? edgeDepth(top, height) : 0;
    const fadeBottom = bottom > 0 ? edgeDepth(bottom - top, height) : 0;
    if (this.fadeTop !== fadeTop) {
      this.fadeTop = fadeTop;
      this.edges.style.setProperty('--fade-top', fadeTop + 'px');
    }
    if (this.fadeBottom !== fadeBottom) {
      this.fadeBottom = fadeBottom;
      this.edges.style.setProperty('--fade-bottom', fadeBottom + 'px');
    }
    const windowKey = [start, end, height, atEnd].join('/');
    if (this.painted === windowKey) return;
    this.painted = windowKey;
    // Buffer about one screen in either direction for momentum scroll and quick reversals.
    const buffer = Math.min(8, Math.max(2, end - start + 1));
    const from = Math.max(0, start - buffer);
    const to = Math.min(this.rows.length - 1, end + buffer);
    this.first = this.rows[start]!.start;
    const last = this.rows[end]!.end;
    const total = this.faces.length;
    this.rangeStart.data = (this.first + 1).toLocaleString();
    this.rangeEnd.textContent = this.first + 1 === last ? '' : '-' + last.toLocaleString();
    const max = String(locate(this.rows, bottom - 1) + 1);
    if (this.seek.max !== max) this.seek.max = max;
    this.seek.disabled = bottom <= 0;
    // During a drag the native thumb owns its value. Only feed ordinary scrolling back to it.
    const value = atEnd ? max : String(start);
    if (!this.seek.matches(':active') && this.seek.value !== value) {
      this.seek.value = value;
    }
    paintSlider(this.seek);
    this.seek.setAttribute('aria-valuetext', this.position.textContent ?? '');
    for (const [i, node] of this.mounted) {
      if (i < from || i > to) {
        node.remove();
        this.mounted.delete(i);
      }
    }
    const newFaces: HTMLElement[] = [];
    for (let i = to; i >= from; i--) {
      if (this.mounted.has(i)) continue;
      const row = this.rows[i]!;
      const line = element('div', 'kao-row');
      line.setAttribute('role', 'presentation');
      line.style.top = row.top + 'px';
      line.style.height = row.height + 'px';
      for (let j = row.start; j < row.end; j++) {
        const tile = this.card(this.faces[j]!);
        tile.setAttribute('role', 'listitem');
        tile.setAttribute('aria-setsize', String(total));
        tile.setAttribute('aria-posinset', String(j + 1));
        tile.dataset.index = String(j);
        line.append(tile);
        newFaces.push(tile.querySelector<HTMLElement>('.kao-text')!);
      }
      this.canvas.insertBefore(line, this.mounted.get(i + 1) ?? null);
      this.mounted.set(i, line);
    }
    // Read all intrinsic widths before writing scales, including fallback fonts and emoji.
    const ratios = newFaces.map(node => (node.parentElement!.clientWidth - 16) / Math.max(1, node.offsetWidth));
    ratios.forEach((ratio, i) => { if (ratio < 1) newFaces[i]!.style.transform = 'scale(' + ratio + ')'; });
    if (this.active < this.first || this.active >= last) this.active = this.first;
    this.focusable();
  }

  private focusable(): void {
    for (const button of this.canvas.querySelectorAll('button')) {
      button.tabIndex = Number(button.parentElement!.dataset.index) === this.active ? 0 : -1;
    }
  }

  private keydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    const tile = target.closest<HTMLElement>('.kao-card');
    if (!tile) return;
    const index = Number(tile.dataset.index);
    const i = locate(this.rows, index, 'start');
    let next = index;
    if (event.key === 'ArrowLeft') next--;
    else if (event.key === 'ArrowRight') next++;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = this.faces.length - 1;
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const row = this.rows[i + (event.key === 'ArrowUp' ? -1 : 1)];
      if (row) next = Math.min(row.end - 1, row.start + index - this.rows[i]!.start);
    } else return;
    event.preventDefault();
    if (next < 0 || next >= this.faces.length) return;
    const row = this.rows[locate(this.rows, next, 'start')]!;
    const offset = this.viewport.scrollTop;
    if (row.top < offset) this.viewport.scrollTop = row.top;
    else if (row.top + row.height > offset + this.viewport.clientHeight) this.viewport.scrollTop = row.top + row.height - this.viewport.clientHeight;
    this.active = next;
    this.paint();
    const action = target.closest('.kao-star') ? '.kao-star' : target.closest('.kao-topic') ? '.kao-topic' : '.kao-copy';
    this.focusCard(next, action);
  }
}
