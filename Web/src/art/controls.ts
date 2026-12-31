import { button, element, field, input, option, paintSlider, segmented, slider, type Segmented } from '../ui/dom.js';
import { disclosure, expand, resizeCards } from '../ui/motion.js';
import { characterSet, MAX_COLUMNS, MAX_ROWS, type ArtSettings } from './engine.js';
import { family, type Font } from './output.js';
import { textGlyphs, type Fill, type TextOptions } from './textArt.js';
import type { Labels } from './labels.js';

export const sets = {
  simple: ' .:-=+*#%@',
  detailed: ' .\'\x60^",:;Il!i~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  blocks: ' ░▒▓█',
  dots: ' ⠁⠃⠇⡇⡗⡷⡿⣿',
  binary: ' 01',
  kana: '　ノイクフタツテオカメホネキサヲワヨロミハムマアリナセモルヌチレケヒトスン',
  custom: '',
};
type SetId = keyof typeof sets;
type Panel = 'layout' | 'glyphs' | 'tone' | 'style';
const tones = { exposure: 0, contrast: 10, gamma: 0.8, highlights: 0, shadows: 0, edges: 0 };
type Tone = keyof typeof tones;
type Numeric = Tone | 'columns' | 'rows' | 'weight' | 'height' | 'gap' | 'wrap';
type Background = ArtSettings['background'];
export function artBackground(override: Background | null, prefersDark: boolean): Background {
  return override ?? (prefersDark ? 'dark' : 'light');
}

export const initial = () => ({
  face:'system' as Font | 'pixel', faceName:'', weight:550, height:24, gap:1, wrap:12,
  style:'solid' as TextOptions['style'], fill:'single' as Fill, ink:'█', seed: Math.random() * 4294967296 >>> 0, inkColor:'#277e9a',
  columns: 96, rows: 52, lock: true, font: 'mono' as Font, name: '',
  background: null as Background | null, color: true, invert: false,
  preset: 'simple' as SetId, custom: sets.simple, extra: '', exclude: '', ...tones,
});

export class ArtControls {
  readonly root = element('div', 'list art-controls');
  private values = initial();
  private textMode = false;
  private panel: Panel = 'layout';
  private rowControl?: (value: number) => void;
  private readonly scheme = matchMedia('(prefers-color-scheme: dark)');
  private paper?: Segmented<Background>;
  private labels!: Labels;
  constructor(private readonly changed: () => void) {
    this.scheme.addEventListener('change', () => {
      if (this.values.background !== null) return;
      this.paper?.select(this.background, true);
      this.changed();
    });
  }

  setTextMode(active: boolean): void {
    this.textMode = active;
    this.panel = active ? 'style' : 'layout';
    this.localize(this.labels);
  }

  get sourceLocal(): boolean { return this.values.face === 'local'; }

  get textOptions(): TextOptions | null {
    const {face, faceName, weight, height, gap, wrap, style, fill, ink, seed, inkColor} = this.values;
    const font = face === 'pixel' ? null : family(face,faceName);
    if (!font && face !== 'pixel') return null;
    return {font, weight, height, gap, wrap, style, fill, ink, seed, color:inkColor};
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
    return this.values.preset === 'custom' ? this.values.custom : sets[this.values.preset];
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
    const keys: Panel[] = this.textMode ? ['style','glyphs','layout'] : ['layout','glyphs','tone'];
    const panels = keys.map(key => this[key]());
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

  private layout(): HTMLElement {
    const v = this.values, l = this.labels;
    const body = element('div', 'art-pane');
    const lock = input('checkbox', 'switch');
    lock.setAttribute('role', 'switch');
    lock.checked = v.lock;
    lock.addEventListener('change', () => { v.lock = lock.checked; this.changed(); });
    const grid = element('div', 'art-dimensions');
    grid.append(this.number('columns', 1, MAX_COLUMNS), this.number('rows', 1, MAX_ROWS, 1, () => {
      lock.checked = v.lock = false;
    }), field(l.ratio, lock, 'art-ratio'));
    const type = this.fontControl(false);
    const color = input('color','art-ink-color');
    color.value = v.inkColor;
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
    if (!this.textMode) body.append(grid);
    body.append(type, this.segments(l.colors, mode.root));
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
    const label = source ? l.face : this.textMode ? l.draw : l.font;
    name.placeholder = l.localFont;
    name.setAttribute('aria-label', label + ' (' + l.localFont + ')');
    name.value = source ? v.faceName : v.name;
    name.maxLength = 80;
    const local = disclosure(name);
    expand(local, select.value === 'local');
    name.addEventListener('input', () => {
      if (source) v.faceName = name.value;
      else v.name = name.value;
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
    const options = disclosure(size);
    const sync = () => expand(options,v.face !== 'pixel');
    const shape = segmented(['solid','outline'] as const, value => {
      v.style = value;
      shape.select(value,true);
      this.changed();
    });
    shape.setLabels(l);
    shape.select(v.style,false);
    body.append(this.fontControl(true,sync),options,this.segments(l.style,shape.root),
      this.number('gap',0,5),this.number('wrap',0,MAX_COLUMNS),element('p','art-hint',l.manualWrap));
    sync();
    return body;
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
    const sample = element('div', 'art-alphabet');
    const title = element('div');
    title.append(element('span', '', l.effective), count);
    sample.append(title, actual, element('p', '', l.spaces));
    const update = (): void => {
      const chars = this.textMode
        ? textGlyphs({characters:this.pool, extra:v.extra, exclude:v.exclude}, v)
        : characterSet(this.pool, v.extra, v.exclude);
      count.textContent = l.chars.replace('{count}', String(chars.length));
      actual.textContent = chars.map(c => c === ' ' ? '␣' : c).join('');
    };
    preset.addEventListener('change', () => {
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
    const fields = [field(l.preset,preset), field(l.pool,pool,'stacked'), field(l.extra,extra), field(l.exclude,exclude), sample];
    if (!this.textMode) {
      update();
      body.append(...fields);
      return body;
    }
    sample.querySelector('p')!.textContent = l.textSpaces;
    const choices = element('select');
    for (const mode of ['single','cycle','random','density'] as const) choices.append(option(mode,l[mode]));
    choices.value = v.fill;
    const single = input('text','text-field');
    single.maxLength = 64;
    single.spellcheck = false;
    single.value = v.ink;
    const one = field(l.ink,single);
    const shuffle = button(l.shuffle, () => {
      v.seed = Math.random() * 4294967296 >>> 0;
      this.changed();
    }, 'pill-button art-tone-reset');
    function sync() {
      one.hidden = v.fill !== 'single';
      for (const node of fields) node.hidden = v.fill === 'single';
      shuffle.hidden = v.fill !== 'random';
      update();
    }
    choices.addEventListener('change', () => {
      v.fill = choices.value as Fill;
      resizeCards([this.root],sync);
      this.changed();
    });
    single.addEventListener('input', () => { v.ink = single.value; this.changed(); });
    single.addEventListener('blur', () => {
      v.ink = single.value = textGlyphs({characters:'',extra:'',exclude:''},v)[0] ?? '';
    });
    body.append(field(l.fill,choices),one,...fields,shuffle);
    sync();
    return body;
  }

  private tone(): HTMLElement {
    const body = element('div', 'art-pane art-tone');
    body.append(this.number('exposure', -2, 2, .1), this.number('contrast', -100, 100),
      this.number('gamma', .3, 3, .05), this.number('highlights', -100, 100),
      this.number('shadows', -100, 100), this.number('edges', 0, 100),
      button(this.labels.resetTone, () => {
        Object.assign(this.values, tones);
        this.localize(this.labels);
        this.changed();
      }, 'pill-button art-tone-reset'));
    return body;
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
      if (box.value && box.validity.valid) apply(box.valueAsNumber);
    });
    box.addEventListener('change', () => {
      if (box.value && !box.validity.valid) {
        range.value = box.value;
        apply(range.valueAsNumber);
      }
      box.value = String(this.values[key]);
    });
    box.addEventListener('blur', () => { box.value = String(this.values[key]); });
    if (key === 'rows') this.rowControl = sync;
    sync(this.values[key]);
    row.append(label, range, box);
    return row;
  }
}
