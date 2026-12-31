import type { LocaleId } from '../localization.js';
import { button, element, field, iconButton, input, paintSlider, segmented, setIconLabel, slider } from '../ui/dom.js';
import { initialRange, Renderer } from './renderer.js';

const labels = {
  'zh-Hans': {
    red: '红色文字', silver: '银色文字', mode: '下行', text: '自定义', original: '原图', offset: '下行水平位置',
    paper: '背景', white: '白色', transparent: '透明', reset: '恢复示例', open: '在新标签页打开', save: '保存PNG',
    empty: '输入任意一行文字即可预览', drag: '左右拖动预览可移动下行', error: '无法导出图片，请重试。',
  },
  ja: {
    red: '赤色の文字', silver: '銀色の文字', mode: '下段', text: '文字', original: '元の画像', offset: '下段の横位置',
    paper: '背景', white: '白', transparent: '透明', reset: '初期値に戻す', open: '新しいタブで開く', save: 'PNGを保存',
    empty: '文字を入力するとプレビューが表示されます', drag: '左右にドラッグして下段を移動', error: '画像を書き出せませんでした。',
  },
  en: {
    red: 'Red text', silver: 'Silver text', mode: 'Lower line', text: 'Text', original: 'Original', offset: 'Lower line offset',
    paper: 'Background', white: 'White', transparent: 'Clear', reset: 'Restore example', open: 'Open in new tab', save: 'Save PNG',
    empty: 'Type on either line to preview', drag: 'Drag horizontally to move the lower line', error: 'Couldn’t export the image. Try again.',
  },
};
type Toast = (message: string, error?: boolean) => void;

class ChoyenPage {
  private readonly renderer = new Renderer();
  private readonly reset = button('', () => this.restore(), 'pill-button');
  private readonly red = input('text', 'text-field');
  private readonly silver = input('text', 'text-field');
  private readonly redLabel = element('span', 'field-label');
  private readonly silverLabel = element('span', 'field-label');
  private readonly silverField = field(this.silverLabel, this.silver, 'stacked');
  private readonly modeLabel = element('span', 'field-label');
  private readonly mode = segmented(['text', 'original'] as const, value => {
    this.original = value === 'original';
    this.mode.select(value, true);
    this.draw();
  });
  private readonly paperLabel = element('span', 'field-label');
  private readonly paper = segmented(['white', 'transparent'] as const, value => {
    this.white = value === 'white';
    this.paper.select(value, true);
    this.draw();
  });
  private readonly offset = slider(-initialRange, initialRange);
  private readonly offsetLabel = element('span', 'field-label');
  private readonly position = input('number', 'number-field choyen-position');
  private readonly stage = element('div', 'choyen-stage');
  private readonly canvas = element('canvas');
  private readonly empty = element('p');
  private readonly size = element('span', 'choyen-size');
  private readonly hint = element('p', 'choyen-hint');
  private readonly open = iconButton('expand', () => this.export(true), 'pill-button');
  private readonly save = button('', () => this.export(false), 'pill-button prominent');
  private original = false;
  private white = false;
  private locale: LocaleId = 'en';
  private unitsPerPixel = 1;

  constructor(root: HTMLElement, tools: HTMLElement, private readonly toast: Toast, private readonly image: HTMLImageElement) {
    tools.replaceChildren(this.reset);
    const preview = element('div', 'list choyen-preview');
    this.canvas.setAttribute('role', 'img');
    this.stage.append(this.canvas, this.empty);
    const actions = element('div', 'choyen-actions');
    actions.append(this.size, this.open, this.save);
    preview.append(this.stage, actions);
    const side = element('div', 'choyen-side');
    side.append(preview, this.hint);

    const controls = element('div', 'list choyen-controls');
    const mode = element('div', 'field');
    mode.append(this.modeLabel, this.mode.root);
    const paper = element('div', 'field');
    paper.append(this.paperLabel, this.paper.root);
    const positionRow = element('div', 'field slider-field');
    const caption = element('label', 'choyen-caption');
    caption.append(this.offsetLabel, this.position);
    positionRow.append(caption, this.offset);
    controls.append(field(this.redLabel, this.red, 'stacked'), mode, this.silverField,
      positionRow, paper);
    root.replaceChildren(side, controls);
    for (const entry of [this.red, this.silver]) {
      entry.spellcheck = false;
      entry.autocomplete = 'off';
      entry.maxLength = 160;
      entry.addEventListener('input', () => this.draw());
    }
    this.offset.addEventListener('input', () => this.draw(false));
    this.position.step = '1';
    this.position.addEventListener('input', () => {
      const next = this.position.valueAsNumber;
      if (Number.isSafeInteger(next)) this.draw(false, next);
    });
    this.position.addEventListener('blur', () => { this.position.value = this.offset.value; });
    this.position.addEventListener('keydown', event => {
      if (event.key === 'Enter') this.position.blur();
    });
    this.enableDrag();
    this.restore();
  }

  localize(locale: LocaleId): void {
    this.locale = locale;
    const l = labels[locale];
    this.redLabel.textContent = l.red;
    this.silverLabel.textContent = l.silver;
    this.modeLabel.textContent = l.mode;
    this.mode.root.setAttribute('aria-label', l.mode);
    this.mode.setLabels(l);
    this.paperLabel.textContent = l.paper;
    this.paper.root.setAttribute('aria-label', l.paper);
    this.paper.setLabels(l);
    this.offsetLabel.textContent = l.offset;
    this.offset.setAttribute('aria-label', l.offset);
    this.position.setAttribute('aria-label', l.offset);
    this.reset.textContent = l.reset;
    this.empty.textContent = l.empty;
    this.hint.textContent = l.drag;
    setIconLabel(this.open, l.open);
    this.save.textContent = l.save;
  }

  private restore(): void {
    this.red.value = '5000兆円';
    this.silver.value = '欲しい!';
    this.original = false;
    this.white = false;
    this.mode.select('text', false);
    this.paper.select('transparent', false);
    this.offset.value = '200';
    this.draw();
  }

  private draw(fitRange = true, offset = this.offset.valueAsNumber): void {
    const red = this.red.value, silver = this.original ? '欲しい!' : this.silver.value;
    const box = this.renderer.draw(this.canvas, red, this.original ? this.image : silver, offset, this.white);
    this.silverField.hidden = this.original;
    this.position.disabled = this.offset.disabled = !box?.range;
    if (box?.range) {
      // Keep the thumb scale stable during a gesture. Typed offsets can extend
      // it in either direction, even beyond the measured text widths.
      const min = fitRange ? box.range.min : Number(this.offset.min);
      const max = fitRange ? box.range.max : Number(this.offset.max);
      this.offset.min = String(Math.min(min, offset));
      this.offset.max = String(Math.max(max, offset));
      this.offset.valueAsNumber = offset;
    }
    if (document.activeElement !== this.position || this.position.valueAsNumber !== offset) {
      this.position.value = this.offset.disabled ? '' : this.offset.value;
    }
    paintSlider(this.offset);
    this.stage.classList.toggle('transparent', !this.white);
    this.stage.classList.toggle('movable', !this.offset.disabled);
    this.hint.hidden = this.offset.disabled;
    this.canvas.hidden = this.open.disabled = this.save.disabled = !box;
    this.empty.hidden = !!box;
    this.size.textContent = box ? `${this.canvas.width} × ${this.canvas.height}` : '';
    this.canvas.setAttribute('aria-label', [red, silver].filter(Boolean).join(' / '));
    if (box) this.unitsPerPixel = box.width / this.canvas.width;
  }

  private enableDrag(): void {
    let drag: { id: number; start: number; offset: number; ratio: number } | undefined;
    this.stage.addEventListener('pointerdown', event => {
      if (this.offset.disabled || event.button !== 0 || drag) return;
      const rect = this.canvas.getBoundingClientRect();
      const scale = Math.max(this.canvas.width / rect.width, this.canvas.height / rect.height);
      drag = { id: event.pointerId, start: event.clientX, offset: this.offset.valueAsNumber, ratio: scale * this.unitsPerPixel };
      this.stage.setPointerCapture(event.pointerId);
    });
    this.stage.addEventListener('pointermove', event => {
      if (event.pointerId !== drag?.id || !drag) return;
      const next = Math.round(drag.offset + (event.clientX - drag.start) * drag.ratio);
      if (next === this.offset.valueAsNumber) return;
      this.draw(false, next);
    });
    this.stage.addEventListener('lostpointercapture', () => { drag = undefined; });
  }

  private export(open: boolean): void {
    const fail = () => this.toast(labels[this.locale].error, true);
    // Reserve the tab while the click still counts as user activation.
    const tab = open ? window.open('about:blank', '_blank') : null;
    if (open && !tab) return fail();
    if (tab) tab.opener = null;
    this.canvas.toBlob(blob => {
      if (!blob) { tab?.close(); return fail(); }
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.replace(url);
      else {
        const link = element('a');
        link.download = '5000choyen.png';
        link.href = url;
        link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    }, 'image/png');
  }
}

export async function mount(root: HTMLElement, tools: HTMLElement, toast: Toast): Promise<ChoyenPage> {
  const link = element('link');
  link.rel = 'stylesheet';
  link.href = new URL('./page.css', import.meta.url).href;
  const styles = new Promise<void>((resolve, reject) => {
    link.onload = () => resolve();
    link.onerror = reject;
    document.head.append(link);
  });
  const image = new Image();
  image.src = new URL('./hoshii.png', import.meta.url).href;
  try {
    await Promise.all([styles, image.decode()]);
    await Promise.all(['ChoyenSans', 'ChoyenSerif'].map(font => document.fonts.load('900 100px ' + font)));
    return new ChoyenPage(root, tools, toast, image);
  } catch (error) {
    link.remove();
    throw error;
  }
}
