import { blockSets } from './blocks.js';
import { button, element, field, input, option, paintSlider, segmented, slider, type Segmented } from '../ui/dom.js';
import { disclosure, expand, resizeCards } from '../ui/motion.js';
import { characterSet, MAX_COLUMNS, MAX_ROWS, type ArtSettings } from './engine.js';
import { family, type Font } from './output.js';
import type { TextOptions } from './textArt.js';
import type { WrapInfo } from './textMask.js';
import type { Labels } from './labels.js';

export const sets = {
  simple: ' .:-=+*#%@',
  detailed: ' .\'\x60^",:;Il!i~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  solidBlocks: ' █',
  blocks: ' ░▒▓█',
  fineBlocks: blockSets.fineBlocks,
  precisionBlocks: blockSets.quarters,
  boxDrawing: ' ─│┌┐└┘├┤┬┴┼╱╲╳━┃┏┓┗┛┣┫┳┻╋═║╔╗╚╝╠╣╦╩╬',
  geometric: ' ⋅∙○◌◦●◯◎□▫▪■◇◆△▲▽▼◐◑◒◓',
  dots: ' ⠁⠃⠇⡇⡗⡷⡿⣿',
  binary: ' 01',
  kana: '　ノイクフタツテオカメホネキサヲワヨロミハムマアリナセモルヌチレケヒトスン',
  custom: '',
};
type SetId = keyof typeof sets;
type Panel = 'layout' | 'glyphs' | 'tone' | 'style';
const lettering = { face:'system' as Font | 'pixel', faceName:'', weight:550, height:24, style:'solid' as TextOptions['style'] };
const tones = { exposure: 0, contrast: 10, gamma: 0.8, highlights: 0, shadows: 0, edges: 0 };
type Tone = keyof typeof tones;
type Numeric = Tone | 'columns' | 'rows' | 'weight' | 'height' | 'gap' | 'wrap';
type Background = ArtSettings['background'];
export function artBackground(override: Background | null, prefersDark: boolean): Background {
  return override ?? (prefersDark ? 'dark' : 'light');
}

export const initial = () => ({
  ...lettering, gap:1, wrap:12, inkColor:null as string | null,
  columns: 96, rows: 52, lock: true, font: 'mono' as Font, name: '',
  background: null as Background | null, color: true, invert: false,
  direction:'auto' as 'auto'|'horizontal'|'vertical', grid:'quarters' as 'quarters'|'sixths'|'eighths',
  preset: 'simple' as SetId, custom: sets.simple, extra: '', exclude: '', ...tones,
});

export class ArtControls {
  readonly root = element('div', 'list art-controls');
  private values = initial();
  private textMode = false;
  private panel: Panel = 'layout';
  private wrapInfo: WrapInfo | null = null;
  private wrapControl?: (info: WrapInfo | null) => void;
  private shapeOptions?: HTMLElement;
  private fixedSize?: HTMLElement;
  private rowControl?: (value: number) => void;
  private readonly scheme = matchMedia('(prefers-color-scheme: dark)');
  private paper?: Segmented<Background>;
  private inkPicker?: HTMLInputElement;
  private labels!: Labels;
  constructor(private readonly changed: () => void) {
    this.scheme.addEventListener('change', () => {
      if (this.values.background !== null) return;
      this.paper?.select(this.background, true);
      if (this.inkPicker) this.inkPicker.value = this.inkColor;
      this.changed();
    });
  }

  setTextMode(active: boolean): void {
    this.textMode = active;
    if (this.panel === 'style' || this.panel === 'tone') this.panel = active ? 'style' : 'tone';
    this.localize(this.labels);
  }

  get sourceLocal(): boolean { return this.values.face === 'local'; }

  get textOptions(): TextOptions | null {
    const {face, faceName, weight, height, gap, wrap, style} = this.values;
    const font = face === 'pixel' ? null : family(face,faceName);
    if (!font && face !== 'pixel') return null;
    return {font, weight, height, gap, wrap, style, color:this.inkColor};
  }

  private get inkColor(): string {
    return this.values.inkColor ?? (this.background === 'dark' ? '#99e6ff' : '#144565');
  }

  private get background(): Background {
    return artBackground(this.values.background, this.scheme.matches);
  }

  get usesLocalFont(): boolean { return this.values.font === 'local'; }

  get settings(): ArtSettings | null {
    const v = this.values;
    const font = family(v.font, v.name);
    if (!font) return null;
    return {
      columns: v.columns, rows: v.lock ? null : v.rows, font, characters: this.pool,
      extra: v.extra, exclude: v.exclude, background: this.background, color: v.color, invert: v.invert,
      exposure: v.exposure, gamma: v.gamma, contrast: v.contrast,
      highlights: v.highlights, shadows: v.shadows, edges: v.edges,
    };
  }

  private get pool(): string {
    const v = this.values;
    if (v.preset === 'custom') return v.custom;
    if (v.preset === 'fineBlocks' && v.direction !== 'auto') return blockSets[v.direction];
    if (v.preset === 'precisionBlocks') return blockSets[v.grid];
    return sets[v.preset];
  }

  reportWrap(info: WrapInfo | null): void {
    this.wrapInfo = info;
    this.wrapControl?.(info);
  }

  reportRows(rows: number): void {
    if (!this.values.lock) return;
    this.values.rows = Math.min(MAX_ROWS, rows);
    this.rowControl?.(this.values.rows);
  }

  reset(): void {
    this.values = initial();
    this.localize(this.labels);
    this.changed();
  }

  localize(labels: Labels): void {
    this.labels = labels;
    const keys: Panel[] = ['layout', 'glyphs', this.textMode ? 'style' : 'tone'];
    const panels = keys.map(key => this[key]());
    this.syncLettering();
    const activate = (key: Panel, animate = true): void => {
      if (animate && this.panel === key) return;
      this.panel = key;
      const show = (): void => {
        panels.forEach((node, i) => node.hidden = key !== keys[i]);
      };
      if (animate) resizeCards([this.root], show);
      else show();
      tabs.select(key, animate);
    };
    const tabs = segmented<Panel>(keys, key => activate(key));
    tabs.root.setAttribute('aria-label', labels.controls);
    tabs.root.classList.add('art-tabs');
    tabs.setLabels(labels);
    this.root.replaceChildren(tabs.root, ...panels);
    activate(this.panel, false);
  }

  private dimensions(): HTMLElement {
    const v = this.values, l = this.labels;
    const grid = element('div', 'art-dimensions');
    if (this.textMode) {
      grid.append(this.number('gap',0,5), this.number('wrap',0,MAX_COLUMNS));
      return grid;
    }
    const lock = input('checkbox', 'switch');
    lock.setAttribute('role', 'switch');
    lock.checked = v.lock;
    lock.addEventListener('change', () => { v.lock = lock.checked; this.changed(); });
    grid.append(this.number('columns', 1, MAX_COLUMNS), this.number('rows', 1, MAX_ROWS, 1, () => {
      lock.checked = v.lock = false;
    }), field(l.ratio, lock, 'art-ratio'));
    return grid;
  }

  private layout(): HTMLElement {
    const v = this.values, l = this.labels;
    const body = element('div', 'art-pane');
    body.append(this.dimensions());
    const color = this.inkPicker = input('color','art-ink-color');
    color.value = this.inkColor;
    color.addEventListener('input', () => { v.inkColor = color.value; this.changed(); });
    const ink = disclosure(field(l.inkColor,color));
    expand(ink, v.color);
    const mode = segmented(['color', 'grayscale'] as const, value => {
      v.color = value === 'color';
      mode.select(value, true);
      expand(ink,v.color);
      this.changed();
    });
    mode.setLabels(l);
    mode.select(v.color ? 'color' : 'grayscale', false);
    const paper = segmented(['dark', 'light'] as const, value => {
      v.background = value;
      color.value = this.inkColor;
      paper.select(value, true);
      this.changed();
    });
    paper.setLabels(l);
    this.paper = paper;
    paper.select(this.background, false);
    paper.root.classList.add('art-paper');
    const inverse = input('checkbox', 'switch');
    inverse.setAttribute('role', 'switch');
    inverse.checked = v.invert;
    inverse.addEventListener('change', () => { v.invert = inverse.checked; this.changed(); });
    body.append(this.segments(l.colors, mode.root));
    if (this.textMode) body.append(ink);
    body.append(this.segments(l.background, paper.root), field(l.invert, inverse));
    return body;
  }

  private fontControl(source: boolean, changed?: () => void): HTMLElement {
    const v = this.values, l = this.labels;
    const select = element('select');
    if (source) select.append(option('pixel',l.pixel));
    for (const key of ['system','serif','mono','courier','local'] as const) {
      select.append(option(key, key === 'local' ? l.localFamily : key === 'courier' ? 'Courier New' : l[key]));
    }
    select.value = source ? v.face : v.font;
    const name = input('text','text-field');
    const label = source ? l.face : l.draw;
    name.placeholder = l.localFont;
    name.setAttribute('aria-label', label + ' (' + l.localFont + ')');
    name.value = source ? v.faceName : v.name;
    name.maxLength = 80;
    const local = disclosure(name);
    expand(local, select.value === 'local');
    name.addEventListener('input', () => {
      if (source) v.faceName = name.value;
      else v.name = name.value;
      changed?.();
      this.changed();
    });
    select.addEventListener('change', () => {
      if (source) v.face = select.value as typeof v.face;
      else v.font = select.value as Font;
      expand(local, select.value === 'local');
      if (select.value === 'local') name.focus({ preventScroll:true });
      changed?.();
      this.changed();
    });
    const type = element('div','art-type');
    type.append(field(label,select),local);
    return type;
  }

  private style(): HTMLElement {
    const v = this.values, l = this.labels;
    const body = element('div','art-pane');
    const size = element('div','art-dimensions');
    size.append(this.number('weight',1,1000), this.number('height',7,64));
    this.shapeOptions = disclosure(size);
    this.fixedSize = element('p','art-hint',l.fixedSize);
    const shape = segmented(['solid','outline'] as const, value => {
      v.style = value;
      shape.select(value,true);
      this.changed();
    });
    shape.setLabels(l);
    shape.select(v.style,false);
    body.append(this.shapeOptions,this.fixedSize,this.segments(l.style,shape.root),
      this.resetPanel(l.resetStyle, lettering));
    return body;
  }

  private syncLettering(): void {
    if (!this.textMode) return;
    const fixed = this.values.face === 'pixel';
    if (this.shapeOptions) expand(this.shapeOptions, !fixed);
    if (this.fixedSize) this.fixedSize.hidden = !fixed;
  }

  private segments(name: string, controls: HTMLElement): HTMLElement {
    const row = element('div', 'field art-mode');
    controls.setAttribute('aria-label', name);
    row.append(element('span', 'field-label', name), controls);
    return row;
  }

  private glyphs(): HTMLElement {
    const v = this.values, l = this.labels;
    const body = element('div', 'art-pane art-characters');
    const preset = element('select');
    for (const key of Object.keys(sets) as SetId[]) preset.append(option(key, l[key]));
    preset.value = v.preset;
    const direction = element('select');
    direction.append(option('auto',l.autoDirection),option('horizontal',l.horizontal),option('vertical',l.vertical));
    direction.value = v.direction;
    const directionRow = field(l.blockDirection,direction);
    const grid = element('select');
    grid.append(option('quarters','2×2'), option('sixths','2×3'), option('eighths','2×4'));
    grid.value = v.grid;
    const gridRow = field(l.blockGrid,grid);
    const pool = element('textarea', 'text-field');
    pool.rows = 2;
    pool.value = this.pool;
    pool.placeholder = l.charsHint;
    const extra = input('text', 'text-field'), exclude = input('text', 'text-field');
    extra.value = v.extra;
    exclude.value = v.exclude;
    for (const control of [pool, extra, exclude]) {
      control.maxLength = 4096;
      control.autocomplete = 'off';
      control.spellcheck = false;
      control.autocapitalize = 'off';
      if (control !== pool) control.placeholder = l.optional;
    }
    const count = element('span');
    const actual = element('code');
    const showFont = () => {
      actual.style.fontFamily = '"IME Grid", ' + (family(v.font,v.name) ?? 'monospace');
    };
    if (this.textMode) {
      body.append(this.fontControl(true, () => this.syncLettering()), element('p','art-hint',l.faceHelp));
    }
    const help = element('p','art-hint');
    const sample = element('div', 'art-alphabet');
    const title = element('div');
    title.append(element('span', '', l.effective), count);
    sample.append(title, actual, element('p', '', l.spaces));
    const update = (): void => {
      const chars = characterSet(this.pool, v.extra, v.exclude);
      directionRow.hidden = v.preset !== 'fineBlocks';
      gridRow.hidden = v.preset !== 'precisionBlocks';
      help.textContent = !gridRow.hidden && v.grid !== 'quarters' ? l.blockHelp : l.setHelp;
      count.textContent = l.chars.replace('{count}', String(chars.length));
      actual.textContent = chars.map(c => c === ' ' ? '␣' : c).join('');
    };
    for (const control of [preset,direction,grid]) control.addEventListener('change', () => {
      v.direction = direction.value as typeof v.direction;
      v.grid = grid.value as typeof v.grid;
      v.preset = preset.value as SetId;
      pool.value = this.pool;
      if (v.preset === 'custom') { pool.focus(); pool.select(); }
      update();
      this.changed();
    });
    for (const ctl of [pool, extra, exclude]) {
      ctl.addEventListener('input', () => {
        if (ctl === pool) {
          preset.value = v.preset = 'custom';
          v.custom = pool.value;
        }
        v.extra = extra.value;
        v.exclude = exclude.value;
        update();
        this.changed();
      });
    }
    update();
    showFont();
    body.append(field(l.preset, preset), directionRow, gridRow, this.fontControl(false, showFont), help,
      field(l.pool, pool, 'stacked'), field(l.extra, extra), field(l.exclude, exclude), sample);
    return body;
  }

  private tone(): HTMLElement {
    const body = element('div', 'art-pane art-tone');
    body.append(this.number('exposure', -2, 2, .1), this.number('contrast', -100, 100),
      this.number('gamma', .3, 3, .05), this.number('highlights', -100, 100),
      this.number('shadows', -100, 100), this.number('edges', 0, 100),
      this.resetPanel(this.labels.resetTone, tones));
    return body;
  }

  private resetPanel(label: string, defaults: typeof tones | typeof lettering): HTMLButtonElement {
    return button(label, () => {
      Object.assign(this.values, defaults);
      this.localize(this.labels);
      this.changed();
    }, 'pill-button art-tone-reset');
  }

  private number(key: Numeric, min: number, max: number, step = 1, editing?: () => void): HTMLElement {
    const name = this.labels[key];
    const row = element('div', 'art-number');
    const range = slider(min, max);
    const box = input('number', 'number-field');
    for (const control of [range, box]) {
      control.min = String(min);
      control.max = String(max);
      control.step = String(step);
      control.setAttribute('aria-label', name);
    }
    box.inputMode = step < 1 || min < 0 ? 'decimal' : 'numeric';
    const label = element('label', 'art-number-head', name);
    box.id = 'art-' + key;
    label.htmlFor = box.id;
    const sync = (value: number): void => {
      range.value = String(value);
      paintSlider(range);
      if (document.activeElement !== box) box.value = range.value;
    };
    const apply = (value: number): void => {
      editing?.();
      this.values[key] = value;
      sync(value);
      this.changed();
    };
    range.addEventListener('input', () => apply(range.valueAsNumber));
    box.addEventListener('input', () => {
      if (key === 'wrap' && box.validity.rangeOverflow) box.value = box.max;
      if (box.value && box.validity.valid) apply(box.valueAsNumber);
    });
    box.addEventListener('change', () => {
      if (box.value && !box.validity.valid) {
        range.value = box.value;
        apply(range.valueAsNumber);
      }
      box.value = range.value;
    });
    box.addEventListener('blur', () => { box.value = range.value; });
    if (key === 'rows') this.rowControl = sync;
    sync(this.values[key]);
    row.append(label, range, box);
    if (key !== 'wrap') return row;

    const group = element('div','art-wrap');
    const hint = element('p','art-hint');
    hint.id = 'art-wrap-hint';
    hint.setAttribute('aria-live','polite');
    range.setAttribute('aria-describedby',hint.id);
    box.setAttribute('aria-describedby',hint.id);
    group.append(row,hint);
    this.wrapControl = info => {
      // Keep the requested limit for when the source grows again.
      const minimum = info && (info.widthLimited || (this.values.wrap > 0 && info.min > 1)) ? info.min : 0;
      range.min = box.min = String(minimum);
      range.max = box.max = String(info?.max ?? MAX_COLUMNS);
      range.disabled = box.disabled = !!info && info.min === info.max && info.widthLimited;
      sync(this.values.wrap);
      const l = this.labels;
      const parts: string[] = [];
      if (info) {
        const counts = info.counts;
        const list = counts.every(n => n === counts[0]) ? counts.slice(0,1) : counts;
        const separator = l.listSeparator;
        parts.push(l.lineCounts.replace('{lines}',String(counts.length)).replace('{counts}',list.join(separator)));
        if (info.widthLimited) parts.push(l.limited);
      }
      if (info && info.min > 1) parts.push(l.minWrap.replace('{min}',String(info.min)));
      if (minimum === 0) parts.push(l.manualWrap);
      hint.textContent = parts.join(l.listSeparator === ', ' ? ' ' : '');
    };
    this.wrapControl(this.wrapInfo);
    return group;
  }
}
