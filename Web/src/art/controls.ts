import { button, element, field, input, option, paintSlider, segmented, slider, type Segmented } from '../ui/dom.js';
import { disclosure, expand, resizeCards } from '../ui/motion.js';
import { characterSet, MAX_COLUMNS, MAX_ROWS, type ArtSettings } from './engine.js';
import { family, type Font } from './output.js';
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
type Panel = 'layout' | 'glyphs' | 'tone';
const tones = { exposure: 0, contrast: 10, gamma: 0.8, highlights: 0, shadows: 0, edges: 0 };
type Tone = keyof typeof tones;
type Numeric = Tone | 'columns' | 'rows';
type Background = ArtSettings['background'];
export function artBackground(override: Background | null, prefersDark: boolean): Background {
  return override ?? (prefersDark ? 'dark' : 'light');
}

export const initial = () => ({
  columns: 96, rows: 52, lock: true, font: 'mono' as Font, name: '',
  background: null as Background | null, color: true, invert: false,
  preset: 'simple' as SetId, custom: sets.simple, extra: '', exclude: '', ...tones,
});

export class ArtControls {
  readonly root = element('div', 'list art-controls');
  private values = initial();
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
    const panels = { layout: this.layout(), glyphs: this.glyphs(), tone: this.tone() };
    const activate = (key: Panel, animate = true): void => {
      if (animate && this.panel === key) return;
      this.panel = key;
      const show = (): void => {
        for (const [id, node] of Object.entries(panels)) node.hidden = key !== id;
      };
      if (animate) resizeCards([this.root], show);
      else show();
      tabs.select(key, animate);
    };
    const tabs = segmented<Panel>(['layout', 'glyphs', 'tone'], key => activate(key));
    tabs.root.setAttribute('aria-label', labels.controls);
    tabs.root.classList.add('art-tabs');
    tabs.setLabels(labels);
    this.root.replaceChildren(tabs.root, ...Object.values(panels));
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
    const font = element('select');
    for (const key of ['mono', 'courier', 'system', 'serif', 'local'] as const) {
      font.append(option(key, key === 'local' ? l.localFamily : key === 'courier' ? 'Courier New' : l[key]));
    }
    font.value = v.font;
    const fontName = input('text', 'text-field');
    fontName.placeholder = l.localFont;
    fontName.setAttribute('aria-label', l.localFont);
    fontName.value = v.name;
    fontName.maxLength = 80;
    const localFont = disclosure(fontName);
    expand(localFont, v.font === 'local');
    fontName.addEventListener('input', () => { v.name = fontName.value; this.changed(); });
    font.addEventListener('change', () => {
      v.font = font.value as Font;
      expand(localFont, v.font === 'local');
      if (v.font === 'local') fontName.focus({ preventScroll: true });
      this.changed();
    });
    const type = element('div', 'art-type');
    type.append(field(l.font, font), localFont);
    const mode = segmented(['color', 'grayscale'] as const, value => {
      v.color = value === 'color';
      mode.select(value, true);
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
    body.append(grid, type, this.segments(l.colors, mode.root), this.segments(l.background, paper.root), field(l.invert, inverse));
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
      const chars = characterSet(this.pool, v.extra, v.exclude);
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
    update();
    body.append(field(l.preset, preset), field(l.pool, pool, 'stacked'), field(l.extra, extra), field(l.exclude, exclude), sample);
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
