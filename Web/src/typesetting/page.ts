import { MAX_WRAP } from '../core/frame.js';
import { graphemes } from '../core/unicode.js';
import { messages, type LocaleId } from '../localization.js';
import { DEFAULT_PREFERENCES } from '../state/preferences.js';
import { button, element, field, input, option } from '../ui/dom.js';
import { disclosure, expand, resizeCards } from '../ui/motion.js';
import type { EditorHost } from '../ui/standalone.js';
import { labels } from './labels.js';
import { LayoutOptions, layoutResult, modes, type Mode } from './layout.js';

const glyphs: Record<Mode,string> = {
  frame:'M3 4h18v16H3z M8 9h8m-4 0v7',
  vertical:'M5 4h5m-5 5h5m-5 5h5m-5 5h5M17 4v16m-3-3 3 3 3-3',
  shape:'M12 20 4 12C-1 6 7 0 12 7c5-7 13-1 8 5Z',
  banner:'M3 5h18v5h-5V8h-2v9h2v3H8v-3h2V8H8v2H3z',
  paragraph:'M3 5h18M6 10h12M3 15h18M8 20h8',
  divider:'M2 12h5m10 0h5M12 7l3 5-3 5-3-5z',
};

function symbol(mode: Mode): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add('icon');
  const path = document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',glyphs[mode]);
  svg.append(path);
  return svg;
}

class TypesettingPage {
  readonly layoutPreview = element('div','layout-preview');
  private readonly settings = new LayoutOptions();
  private readonly modes = element('div','list layout-modes');
  private readonly controls = element('div','list layout-settings');
  private readonly reset = button('', () => this.restore(), 'pill-button');
  private locale: LocaleId = 'en';

  constructor(root: HTMLElement, private readonly host: EditorHost) {
    this.modes.setAttribute('role','group');
    this.controls.setAttribute('role','group');
    for (const mode of modes) {
      const choice = button('', () => {
        if (mode === this.settings.mode) return;
        this.settings.mode = mode;
        this.refresh();
        const output = this.layoutPreview.querySelector('pre');
        if (output) output.scrollTo(0, 0);
      }, 'layout-mode');
      choice.dataset.mode = mode;
      choice.append(symbol(mode), element('span'));
      this.modes.append(choice);
    }
    root.replaceChildren(this.modes, this.layoutPreview, this.controls);
    root.addEventListener('click', () => host.model.commitDraft(), true);
  }

  layoutResult() { return layoutResult(this.host.model, this.locale, this.settings); }

  localize(locale: LocaleId): void {
    this.locale = locale;
    this.modes.setAttribute('aria-label',messages(locale).ui.sections.typesetting);
    this.reset.textContent = labels[locale].reset;
    this.renderControls();
  }

  private refresh(): void {
    resizeCards([this.controls], () => this.renderControls());
    this.host.update();
  }

  private restore(): void {
    const prefs = this.host.model.preferences;
    const mode = this.settings.mode;
    if (mode === 'frame') {
      const {frameStyle,frameWrap,frameVertical,framePadding,frameCenter} = DEFAULT_PREFERENCES;
      Object.assign(prefs,{frameStyle,frameWrap,frameVertical,framePadding,frameCenter});
    } else Object.assign(this.settings[mode], new LayoutOptions()[mode]);
    if (mode !== 'banner') {
      prefs.frameFont = DEFAULT_PREFERENCES.frameFont;
      prefs.frameCustomFont = '';
    }
    this.host.save();
    this.refresh();
  }

  private renderControls(): void {
    const l = labels[this.locale];
    const f = messages(this.locale).ui.frame;
    const { mode, vertical, shape, banner, paragraph, divider } = this.settings;
    const prefs = this.host.model.preferences;
    for (const choice of this.modes.querySelectorAll('button')) {
      const key = choice.dataset.mode as Mode;
      choice.querySelector('span')!.textContent = l.modes[key];
      choice.setAttribute('aria-pressed', String(key === mode));
    }
    this.controls.setAttribute('aria-label', l.modes[mode]);
    const body = element('div','controls-body frame-controls');
    const change = () => {
      if (mode === 'frame') this.host.save();
      this.host.update();
    };
    function select<T extends string>(caption: string, entries: Record<T,string>, value: T, set: (key:T)=>void) {
      const el = element('select');
      for (const key of Object.keys(entries) as T[]) el.append(option(key,entries[key]));
      el.value = value;
      el.addEventListener('change', () => { set(el.value as T); change(); });
      body.append(field(caption,el));
    }
    function number(caption: string, value: number, min: number, max: number, set:(n:number)=>void, step = 1) {
      const el = input('number','number-field');
      el.inputMode = 'numeric';
      el.min = String(min);
      el.max = String(max);
      el.step = String(step);
      el.value = String(value);
      const update = (n: number) => { if (n !== value) { value = n; set(n); change(); } };
      el.addEventListener('input', () => { if (el.value && el.validity.valid) update(el.valueAsNumber); });
      el.addEventListener('blur', () => {
        const n = min + step * Math.round(((el.valueAsNumber || 0) - min) / step);
        update(Math.max(min, Math.min(max, n)));
        el.value = String(value);
      });
      body.append(field(caption,el));
    }
    function check(caption:string, value:boolean, set:(b:boolean)=>void) {
      const el = input('checkbox','checkbox');
      el.checked = value;
      el.addEventListener('change', () => { set(el.checked); change(); });
      body.append(field(caption,el,'check-field'));
      return el;
    }
    function character(caption:string, value:string, fallback:string, set:(text:string)=>void) {
      const el = input('text','text-field');
      el.value = value;
      el.maxLength = 64;
      el.placeholder = fallback;
      const commit = () => { set(graphemes(el.value.trim())[0] ?? fallback); change(); };
      el.addEventListener('input', event => { if (!(event as InputEvent).isComposing) commit(); });
      el.addEventListener('compositionend', commit);
      el.addEventListener('blur', () => { el.value = graphemes(el.value.trim())[0] ?? fallback; });
      body.append(field(caption,el,'layout-char'));
    }
    function hint(text:string) {
      const el = element('p','row-detail',text);
      body.append(el);
      return el;
    }
    if (mode !== 'banner') {
      const custom = input('text','text-field');
      custom.value = prefs.frameCustomFont;
      custom.maxLength = 100;
      custom.placeholder = 'Helvetica Neue';
      custom.spellcheck = false;
      custom.addEventListener('input', () => { prefs.frameCustomFont = custom.value; this.host.save(); this.host.update(); });
      const name = disclosure(field(f.name,custom,'stacked'));
      select(f.font,f.fonts,prefs.frameFont,key => { prefs.frameFont = key; if (mode !== 'frame') this.host.save(); expand(name,key==='custom'); });
      expand(name,prefs.frameFont==='custom');
      body.append(name);
    }
    switch (mode) {
      case 'frame': {
        select(f.style,f.styles,prefs.frameStyle,key => { prefs.frameStyle = key; sync(); });
        const stress = disclosure(element('p','row-detail',f.stressHint));
        body.append(stress);
        number(f.wrap,prefs.frameWrap,0,MAX_WRAP,n=>prefs.frameWrap=n);
        const help = hint('');
        const column = check(f.vertical,prefs.frameVertical,b=>{prefs.frameVertical=b;sync();});
        check(f.center,prefs.frameCenter,b=>prefs.frameCenter=b);
        check(f.padding,prefs.framePadding,b=>prefs.framePadding=b);
        function sync() {
          expand(stress,prefs.frameStyle==='stress');
          column.disabled = prefs.frameStyle==='tanzaku';
          column.checked = column.disabled || prefs.frameVertical;
          help.textContent = column.checked ? f.columnHint : f.wrapHint;
        }
        sync();
        break;
      }
      case 'vertical':
        select(l.direction,l.directions,vertical.rtl?'rtl':'ltr',k=>vertical.rtl=k==='rtl');
        select(l.align,l.vertical,vertical.align,k=>vertical.align=k);
        number(l.height,vertical.wrap,0,MAX_WRAP,n=>vertical.wrap=n);
        hint(l.columnHint);
        number(l.gap,vertical.gap,0,5,n=>vertical.gap=n);
        check(l.punctuation,vertical.punctuation,b=>vertical.punctuation=b);
        break;
      case 'shape':
        select(l.shape,l.shapes,shape.shape,k=>shape.shape=k);
        number(l.size,shape.size,5,31,n=>shape.size=n,2);
        check(l.repeat,shape.repeat,b=>shape.repeat=b);
        hint(l.shapeHint);
        break;
      case 'banner':
        select(l.style,l.styles,banner.style,k=>banner.style=k);
        character(l.ink,banner.ink,'█',s=>banner.ink=s);
        number(l.tracking,banner.gap,0,5,n=>banner.gap=n);
        number(l.count,banner.wrap,0,MAX_WRAP,n=>banner.wrap=n);
        hint(l.bannerHint);
        break;
      case 'paragraph':
        select(l.align,l.horizontal,paragraph.align,k=>paragraph.align=k);
        number(f.wrap,paragraph.wrap,0,MAX_WRAP,n=>paragraph.wrap=n);
        hint(f.wrapHint);
        number(l.indent,paragraph.indent,0,20,n=>paragraph.indent=n);
        number(l.spacing,paragraph.spacing,0,5,n=>paragraph.spacing=n);
        break;
      case 'divider':
        select(l.position,l.positions,divider.position,k=>divider.position=k);
        character(l.mark,divider.mark,'─',s=>divider.mark=s);
        number(l.width,divider.width,1,MAX_WRAP,n=>divider.width=n);
        hint(l.dividerHint);
        break;
    }
    this.controls.replaceChildren(body,this.reset);
  }
}

export async function mount(root: HTMLElement, _tools: HTMLElement, _toast: unknown, host: EditorHost) {
  const link = element('link');
  link.rel = 'stylesheet';
  link.href = new URL('./page.css',import.meta.url).href;
  await new Promise<void>((resolve,reject) => {
    link.onload = () => resolve();
    link.onerror = () => { link.remove(); reject(new Error('Stylesheet unavailable')); };
    document.head.append(link);
  });
  return new TypesettingPage(root,host);
}
