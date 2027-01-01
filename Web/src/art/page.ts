import { messages, type LocaleId } from '../localization.js';
import { button, element, icon, iconButton, input, isEditableTarget, segmented, setIconLabel } from '../ui/dom.js';
import type { EditorHost } from '../ui/standalone.js';
import { convertText } from './textArt.js';
import { ArtControls } from './controls.js';
import { ArtError, convert, type ArtResult } from './engine.js';
import { labels } from './labels.js';
import { exportFile, paint, plainText, rasterSize, type Format } from './output.js';
import { decode, isInstalled, type Source } from './source.js';

type Toast = (text: string, error?: boolean) => void;
type Mode = 'art' | 'source';
const imageLimit = 40 * 1024 * 1024;
const paths = {
  photo: 'M3 7a2 2 0 0 1 2-2h9M3 7v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6M3 17l5-5 5 5 3-3 5 5M19 2v7M15.5 5.5h7M13 9.5h.01',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
};
function glyph(key: keyof typeof paths): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', paths[key]);
  svg.append(path);
  return svg;
}

export class ArtPage {
  private locale: LocaleId = 'en';
  private active = false;
  private mode: Mode = 'art';
  private textMode = false;
  private initialized = false;
  private readonly kind = segmented(['image','text'] as const, value => this.switchSource(value === 'text'));
  private readonly imageHead = element('div', 'art-head');
  private readonly textHead = element('div','art-text-head');
  private readonly textTitle = element('label','art-meta');
  private readonly text = element('textarea','text-field');
  private source: Source | null = null;
  private result: ArtResult | null = null;
  private picture: HTMLCanvasElement | null = null;
  private readonly controls = new ArtControls(() => {
    this.mode = 'art';
    this.schedule();
  });
  private readonly file = input('file');
  private readonly reset = iconButton('refresh', () => {
    this.controls.reset();
    this.toast(this.l.resetDone);
  }, 'pill-button art-reset');
  private readonly choose = button('', () => this.file.click(), 'pill-button');
  private readonly details = element('span', 'art-meta');
  private readonly thumb = element('canvas');
  private readonly remove = iconButton('close', () => {
    this.useSource(null);
    void this.open();
  }, 'close-button art-remove');
  private readonly modes = segmented<Mode>(['art', 'source'], mode => { this.mode = mode; this.display(); });
  private readonly stage = element('div', 'art-stage');
  private readonly viewer = element('div', 'art-viewer');
  private readonly expand = iconButton('expand', () => this.enlarge(), 'close-button art-expand');
  private readonly size = element('span', 'art-size');
  private readonly copy = button('', () => void this.copyText(), 'pill-button art-copy');
  private readonly download = button('', () => this.exportMenu(), 'pill-button art-save');
  private readonly info = element('p', 'art-local');
  private readonly status = element('p', 'art-status');
  private readonly drop = element('div', 'art-drop');
  private readonly dialog = element('dialog', 'art-dialog glass');
  private render: AbortController | null = null;
  private opening: AbortController | null = null;
  private exporting: AbortController | null = null;
  private timer = 0;
  private dirty = false;
  private failed: ArtError | 'unavailable' | 'failed' | null = null;
  private depth = 0;

  constructor(private readonly root: HTMLElement, tools: HTMLElement, private readonly toast: Toast, private readonly host: EditorHost) {
    this.file.type = 'file';
    this.file.accept = 'image/*';
    this.file.hidden = true;
    this.file.addEventListener('change', () => {
      const file = this.file.files?.[0];
      this.file.value = '';
      if (file) void this.open(file);
    });
    tools.replaceChildren(this.reset, this.choose, this.file);
    const side = element('div', 'art-side');
    const preview = element('div', 'list art-preview');
    const head = this.imageHead;
    this.kind.root.classList.add('art-kind');
    this.textHead.hidden = true;
    this.text.id = 'art-source-text';
    this.textTitle.htmlFor = this.text.id;
    this.text.rows = 2;
    this.text.spellcheck = false;
    this.text.addEventListener('input', () => this.schedule());
    this.textHead.append(this.textTitle,this.text);
    const id = element('div', 'art-id');
    this.thumb.width = 88;
    this.thumb.height = 88;
    this.thumb.setAttribute('aria-hidden', 'true');
    id.append(this.thumb, this.details, this.remove);
    head.append(id, this.modes.root);
    this.status.setAttribute('role', 'status');
    this.size.setAttribute('aria-live', 'polite');
    this.stage.append(this.viewer, this.expand, this.status);
    const foot = element('div', 'art-foot');
    foot.append(this.size, this.copy, this.download);
    preview.append(head, this.textHead, this.stage, foot);
    side.append(preview, this.info);
    this.dialog.addEventListener('click', event => {
      if (event.target !== this.dialog) return;
      const r = this.dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) this.dialog.close();
    });
    this.dialog.addEventListener('close', () => {
      this.dialog.replaceChildren();
      this.dialog.classList.remove('art-large');
      this.display();
    });
    this.drop.hidden = true;
    this.drop.setAttribute('aria-hidden', 'true');
    root.replaceChildren(this.kind.root,side, this.controls.root, this.drop, this.dialog);
    this.listenForImages();
  }

  private get l() { return labels[this.locale]; }

  localize(locale: LocaleId): void {
    this.locale = locale;
    const l = this.l;
    this.controls.localize(l);
    this.choose.replaceChildren(glyph('photo'), l.choose);
    this.copy.replaceChildren(icon('copy'), l.copy);
    this.download.replaceChildren(glyph('save'), l.download);
    this.modes.setLabels(l);
    this.modes.root.setAttribute('aria-label', l.compare);
    setIconLabel(this.reset, l.reset);
    setIconLabel(this.remove, l.remove);
    setIconLabel(this.expand, l.expand);
    this.size.title = l.dimensions;
    this.kind.setLabels(l);
    this.kind.root.setAttribute('aria-label',l.kind);
    this.textTitle.textContent = l.banner;
    this.text.setAttribute('aria-label',l.textInput);
    this.text.placeholder = l.textHint;
    this.drop.replaceChildren(glyph('photo'), l.drop);
    this.describe();
    this.display();
  }

  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.drop.hidden = true;
      this.depth = 0;
      this.dialog.close();
      this.cancelOpen();
      this.render?.abort();
      this.exporting?.abort();
      window.clearTimeout(this.timer);
    } else if (!this.textMode && !this.source) void this.open();
    else if (this.dirty) this.schedule(0);
    else this.display();
  }

  private switchSource(text: boolean): void {
    if (this.textMode === text) return;
    this.cancelOpen();
    this.mode = 'art';
    this.textMode = text;
    if (text && !this.initialized) {
      this.text.value = this.host.model.target().text;
      this.initialized = true;
    }
    this.controls.setTextMode(text);
    if (this.picture) this.picture.width = 0;
    this.picture = null;
    this.describe();
    this.schedule(0);
    if (!text && !this.source) void this.open();
  }

  private listenForImages(): void {
    const available = (): boolean => this.active && !this.textMode && !this.root.inert && !this.dialog.open;
    document.addEventListener('paste', event => {
      if (!available() || isEditableTarget(event.target)) return;
      const file = Array.from(event.clipboardData?.files ?? []).find(item => item.type.startsWith('image/'));
      if (!file) return;
      event.preventDefault();
      void this.open(file);
    });
    const dragging = (e: DragEvent): boolean => available() && !!e.dataTransfer?.types.includes('Files');
    document.addEventListener('dragenter', e => {
      if (!dragging(e)) return;
      e.preventDefault();
      this.depth++;
      this.drop.hidden = false;
    });
    document.addEventListener('dragover', e => {
      if (!dragging(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });
    document.addEventListener('dragleave', () => {
      this.depth = Math.max(0, this.depth - 1);
      if (!this.depth) this.drop.hidden = true;
    });
    document.addEventListener('drop', e => {
      this.depth = 0;
      this.drop.hidden = true;
      if (!dragging(e)) return;
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file) void this.open(file);
    });
  }

  private describe(): void {
    this.kind.select(this.textMode ? 'text' : 'image',this.active);
    this.choose.hidden = this.imageHead.hidden = this.textMode;
    this.textHead.hidden = !this.textMode;
    if (this.textMode) this.textTitle.after(this.expand);
    else this.viewer.after(this.expand);
    this.info.textContent = this.textMode ? this.l.textInfo : this.l.local;
    if (this.textMode) {
      if (!this.picture) this.stage.style.setProperty('--image-ratio','2');
      return;
    }
    this.thumb.hidden = this.modes.root.hidden = !this.source;
    this.remove.hidden = !this.source?.name;
    if (!this.source) {
      this.details.textContent = '';
      this.thumb.width = 88;
      return;
    }
    const { canvas, width, height } = this.source;
    this.details.textContent = width + ' × ' + height;
    this.stage.style.setProperty('--image-ratio', String(Math.max(1, Math.min(2.5, width / height))));
    const ctx = this.thumb.getContext('2d')!;
    const edge = Math.min(canvas.width, canvas.height);
    ctx.clearRect(0, 0, 88, 88);
    ctx.drawImage(canvas, (canvas.width - edge) / 2, (canvas.height - edge) / 2, edge, edge, 0, 0, 88, 88);
  }

  private cancelOpen(): void {
    this.opening?.abort();
    this.opening = null;
  }

  private async open(file?: File): Promise<void> {
    if (file && file.size > imageLimit) { this.toast(this.l.tooLarge, true); return; }
    this.cancelOpen();
    const task = this.opening = new AbortController();
    this.display();
    try {
      const source = await decode(file, task.signal);
      if (!task.signal.aborted) this.useSource(source);
    } catch {
      if (file && !task.signal.aborted) this.toast(this.l.invalid, true);
    } finally {
      if (this.opening === task) { this.opening = null; this.display(); }
    }
  }

  private useSource(source: Source | null): void {
    this.cancelOpen();
    this.render?.abort();
    if (this.source) this.source.canvas.width = 0;
    this.source = source;
    this.mode = 'art';
    if (this.picture) this.picture.width = 0;
    this.picture = null;
    this.describe();
    this.schedule(0);
  }

  private schedule(delay = 65): void {
    this.render?.abort();
    this.exporting?.abort();
    this.dirty = this.textMode ? !!this.text.value.trim() : !!this.source;
    if (this.textMode) {
      const options = this.controls.textOptions;
      if (!this.dirty) this.controls.reportWrap(null);
      this.text.style.fontFamily = options?.font ?? 'var(--mono)';
      this.text.style.fontWeight = options?.font ? String(options.weight) : '400';
    }
    this.failed = null;
    this.result = null;
    window.clearTimeout(this.timer);
    if (this.active && this.dirty) this.timer = window.setTimeout(() => void this.generate(), delay);
    this.display();
  }

  private async generate(): Promise<void> {
    if (!this.dirty) return;
    const task = this.render = new AbortController();
    const settings = this.controls.settings;
    try {
      if (!settings || (this.controls.usesLocalFont && !isInstalled(settings.font))) {
        this.failed = 'unavailable';
        return;
      }
      let art: ArtResult;
      if (this.textMode) {
        const options = this.controls.textOptions;
        if (!options || (this.controls.sourceLocal && (!options.font || !isInstalled(options.font)))) {
          throw new ArtError('missingSourceFont');
        }
        art = await convertText(this.text.value, settings, options, task.signal, info => {
          if (!task.signal.aborted) this.controls.reportWrap(info);
        });
      } else {
        if (!this.source) return;
        art = await convert(this.source.canvas, settings, task.signal);
      }
      const picture = await paint(art, task.signal);
      if (task.signal.aborted) { picture.width = 0; return; }
      this.result = art;
      if (this.picture) this.picture.width = 0;
      this.picture = picture;
      if (this.textMode) {
        this.stage.style.setProperty('--image-ratio',String(Math.max(1,Math.min(2.5,picture.width/picture.height))));
      } else this.controls.reportRows(art.rows);
    } catch (e) {
      if (task.signal.aborted) return;
      if (this.textMode && e instanceof RangeError) this.controls.reportWrap(null);
      this.failed = e instanceof ArtError ? e : this.textMode && e instanceof RangeError ? new ArtError('textLimit') : 'failed';
    } finally {
      if (!task.signal.aborted) {
        this.dirty = false;
        this.display();
      }
    }
  }

  private display(): void {
    const l = this.l, art = this.result;
    this.modes.select(this.mode, this.active);
    const original = this.mode === 'source';
    const empty = this.textMode ? !this.text.value.trim() : !this.source;
    const canvas = original ? this.source?.canvas : this.failed || empty ? null : this.picture;
    if (!this.dialog.open) {
      if (canvas) {
        canvas.setAttribute('aria-label', original ? l.source : l.art);
        canvas.setAttribute('role', 'img');
        if (this.viewer.firstChild !== canvas) this.viewer.replaceChildren(canvas);
      } else this.viewer.replaceChildren();
    }
    this.copy.disabled = this.download.disabled = !art || !!this.opening || !!this.exporting;
    this.expand.disabled = !canvas || !!this.opening || (!original && !art);
    this.size.textContent = art ? art.columns + ' × ' + art.rows : '…';
    let status = this.opening ? l.loading : empty ? (this.textMode ? l.textHint : l.choose) : this.exporting ? l.exporting : this.dirty && !this.picture ? l.processing : '';
    if (this.failed && !this.opening) {
      status = this.failed instanceof ArtError
        ? l[this.failed.code].replace('{rows}', String(this.failed.requiredRows)) : l[this.failed];
    }
    this.status.textContent = status;
    this.status.hidden = !status;
    this.status.classList.toggle('art-error', !!this.failed);
    this.stage.setAttribute('aria-busy', String(!!this.opening || this.dirty));
  }

  private showDialog(title: string, content: HTMLElement, tool?: HTMLElement): void {
    const header = element('header', 'art-dialog-head');
    const close = iconButton('close', () => this.dialog.close(), 'close-button');
    setIconLabel(close, messages(this.locale).ui.close);
    header.append(element('h2', '', title));
    if (tool) header.append(tool);
    header.append(close);
    this.dialog.setAttribute('aria-label', title);
    this.dialog.replaceChildren(header, content);
    this.dialog.showModal();
  }

  private enlarge(): void {
    const canvas = this.mode === 'art' ? this.picture : this.source?.canvas;
    if (!canvas) return;
    const pane = element('div', 'art-zoom');
    pane.tabIndex = 0;
    pane.append(canvas);
    const zoom = button(this.l.zoom, () => {
      const zoomed = pane.classList.toggle('art-native');
      zoom.textContent = zoomed ? this.l.fit : this.l.zoom;
      pane.scrollTop = pane.scrollLeft = 0;
    }, 'pill-button');
    this.dialog.classList.add('art-large');
    this.showDialog(this.mode === 'art' ? this.l.art : this.l.source, pane, zoom);
  }

  private async copyText(): Promise<void> {
    const result = this.result;
    if (!result) return;
    const text = plainText(result);
    try {
      await navigator.clipboard.writeText(text);
      this.toast(this.l.copied);
    } catch {
      if (!this.active || result !== this.result || this.dialog.open) return;
      const box = element('textarea', 'art-manual text-field');
      box.readOnly = true;
      box.value = text;
      this.showDialog(this.l.manual, box);
      box.select();
    }
  }

  private exportMenu(): void {
    const art = this.result;
    if (!art) return;
    const formats = element('div', 'art-formats');
    const [w, h] = rasterSize(art, true);
    const desc = { txt: this.l.plain, html: this.l.webpage, png: w + ' × ' + h + ' px', svg: this.l.vector };
    for (const format of ['txt', 'html', 'png', 'svg'] as const) {
      const row = button('', () => { this.dialog.close(); void this.save(art, format); }, 'pill-button art-format');
      row.append(element('strong', '', format.toUpperCase()), element('span', '', desc[format]), glyph('save'));
      formats.append(row);
    }
    this.showDialog(this.l.format, formats);
  }

  private async save(art: ArtResult, format: Format): Promise<void> {
    const task = this.exporting = new AbortController();
    this.display();
    try {
      const blob = await exportFile(art, format, task.signal);
      if (task.signal.aborted) return;
      const anchor = element('a');
      const stem = this.textMode ? 'banner' : this.source?.name.replace(/\.[^.]*$/, '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 100) || 'unicode';
      anchor.download = stem + '-art.' + format;
      anchor.href = URL.createObjectURL(blob);
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(anchor.href), 60000);
    } catch {
      if (!task.signal.aborted) this.toast(this.l.saveError, true);
    } finally {
      if (this.exporting === task) { this.exporting = null; this.display(); }
    }
  }
}

let styles: Promise<void> | undefined;
export async function mount(root: HTMLElement, tools: HTMLElement, toast: Toast, host: EditorHost): Promise<ArtPage> {
  styles ??= new Promise<void>((resolve, reject) => {
    const link = element('link');
    link.rel = 'stylesheet';
    link.href = new URL('./art.css', import.meta.url).href;
    link.onload = () => resolve();
    link.onerror = () => { link.remove(); styles = undefined; reject(new Error('Cannot load art.css')); };
    document.head.append(link);
  });
  await styles;
  return new ArtPage(root, tools, toast, host);
}
