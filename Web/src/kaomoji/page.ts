import { messages, type LocaleId } from '../localization.js';
import { button, element, icon, iconButton, input, segmented, setIconLabel } from '../ui/dom.js';
import { FaceGrid } from './grid.js';
import { groups, Library, type Data, type Face, type Group, type Kind, type Names, type Topic } from './library.js';

const labels = {
  search: ['搜索颜文字', '顔文字を検索', 'Search kaomoji'],
  prompt: ['搜索', '検索', 'Search'],
  directory: ['分类', 'カテゴリ', 'Categories'],
  all: ['全部', 'すべて', 'All'],
  single: ['单行', '1行', 'Single'],
  multi: ['多行', '複数行', 'Multiline'],
  star: ['收藏', 'お気に入り', 'Favorites'],
  save: ['加入收藏', 'お気に入りに追加', 'Add to favorites'],
  remove: ['取消收藏', 'お気に入りから削除', 'Remove from favorites'],
  copied: ['已复制颜文字', '顔文字をコピーしました', 'Kaomoji copied'],
  empty: ['没有匹配的颜文字', '一致する顔文字がありません', 'No matching kaomoji'],
  noStars: ['点星标收藏喜欢的颜文字', '星を押してお気に入りに追加', 'Select a star to save a kaomoji'],
  temporary: ['本次收藏仅在当前页面有效', 'このページでのみ保存されます', 'Favorites are only saved for this session'],
  reset: ['清除筛选', '絞り込みを解除', 'Reset filters'],
  jump: ['拖动定位', '表示位置を移動', 'Jump to position'],
  number: ['按序号跳转', '番号で移動', 'Go to number'],
  go: ['跳转', '移動', 'Go'],
  top: ['回到开头', '先頭に戻る', 'Back to top'],
} as const;
const groupKeys = Object.keys(groups) as Group[];
const samples: Record<Group, string> = {
  joy: '(*´▽`*)', sad: '(╥﹏╥)', anger: '(＃`Д´)', reaction: '(⊙_⊙)',
  love: '(♡˙︶˙♡)', greeting: '(・ω・)ノ', action: 'ᕙ( •̀‸•́ )ᕗ', daily: '(－ω－) zzZ',
  animal: 'ฅ•ω•ฅ', nature: '❀(*´◡`*)', object: '✧･ﾟ:*', style: 'ʕ•ᴥ•ʔ',
};
const favoriteKey = 'unicode-ime.kaomoji.favorites.v1';
function readFavorites(): Set<string> {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(favoriteKey) ?? '[]');
    if (Array.isArray(items)) return new Set(items.filter(item => typeof item === 'string'));
  } catch { /* Browsing also works without persistent storage. */ }
  return new Set();
}
type Toast = (text: string, error?: boolean) => void;

export class KaomojiPage {
  private locale: LocaleId = 'en';
  private group: Group | null = null;
  private topic: Topic | null = null;
  private kind: Kind = 'all';
  private onlySaved = false;
  private readonly favorites = readFavorites();
  private readonly search = input('search', 'kao-query');
  private readonly clear = iconButton('close', () => { this.search.value = ''; this.search.focus(); this.refresh(); });
  private readonly kinds = segmented<Kind>(['all', 'single', 'multi'], kind => {
    this.kind = kind;
    this.refresh();
  });
  private readonly saved = button('', () => { this.onlySaved = !this.onlySaved; this.refresh(); }, 'pill-button kao-saved');
  private readonly categories = button('', () => this.browse(this.group), 'kao-categories');
  private readonly chips = element('div', 'kao-chips');
  private readonly empty = element('div', 'kao-empty');
  private readonly dialog = element('dialog', 'glass kao-dialog');
  private readonly top = iconButton('bottom', () => this.toStart(), 'kao-top');
  private readonly grid = new FaceGrid(face => this.card(face));
  private readonly total = element('span', 'visually-hidden');
  private refreshFrame = 0;
  private copyRequest = 0;

  constructor(root: HTMLElement, tools: HTMLElement, private readonly library: Library, private readonly toast: Toast) {
    const bar = element('div', 'kao-bar');
    const field = element('label', 'kao-search');
    this.search.autocomplete = 'off';
    this.search.spellcheck = false;
    this.search.maxLength = 128;
    this.search.enterKeyHint = 'search';
    this.search.addEventListener('input', event => {
      if ((event as InputEvent).isComposing) return;
      this.schedule();
    });
    this.search.addEventListener('compositionend', () => this.schedule());
    this.search.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) this.search.blur();
    });
    field.append(icon('search'), this.search, this.clear);
    bar.append(field, this.kinds.root);
    const nav = element('div', 'kao-nav');
    this.categories.setAttribute('aria-haspopup', 'dialog');
    nav.append(this.categories, this.chips);
    const foot = element('div', 'kao-footer');
    this.total.setAttribute('role', 'status');
    this.grid.position.addEventListener('click', () => this.goToNumber());
    foot.append(this.grid.position, this.grid.seek, this.top, this.total);
    this.dialog.addEventListener('click', event => {
      if (event.target !== this.dialog) return;
      const box = this.dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) this.dialog.close();
    });
    tools.replaceChildren(this.saved);
    root.replaceChildren(bar, nav, this.grid.frame, this.empty, foot, this.dialog);
  }

  private t(names: Names): string {
    return names[this.locale === 'zh-Hans' ? 0 : this.locale === 'ja' ? 1 : 2];
  }

  localize(locale: LocaleId): void {
    this.locale = locale;
    const ui = messages(locale).ui;
    this.search.setAttribute('aria-label', this.t(labels.search));
    this.search.placeholder = ui.withNote(this.t(labels.prompt), '中文 / 日本語 / EN');
    setIconLabel(this.clear, ui.clear);
    this.kinds.setLabels({ all: this.t(labels.all), single: this.t(labels.single), multi: this.t(labels.multi) });
    this.kinds.root.setAttribute('aria-label', ui.sections.kaomoji);
    this.dialog.setAttribute('aria-label', this.t(labels.directory));
    this.grid.viewport.setAttribute('aria-label', ui.sections.kaomoji);
    this.grid.seek.setAttribute('aria-label', this.t(labels.jump));
    this.grid.position.title = this.t(labels.number);
    setIconLabel(this.top, this.t(labels.top));
    this.refresh();
  }

  toStart(): void { this.grid.jump(0); }

  setActive(active: boolean): void {
    if (active) return;
    this.copyRequest++;
    this.dialog.close();
  }

  private showDialog(title: string, ...content: HTMLElement[]): void {
    // A late clipboard denial must not replace a newer dialog.
    this.copyRequest++;
    this.dialog.setAttribute('aria-label', title);
    this.dialog.replaceChildren(...content);
    if (!this.dialog.open) this.dialog.showModal();
  }

  private schedule(): void {
    if (!this.refreshFrame) this.refreshFrame = requestAnimationFrame(() => {
      this.refreshFrame = 0;
      this.refresh();
    });
  }

  private choose(group: Group | null, topic: Topic | null = null): void {
    this.group = group;
    this.topic = topic;
    this.dialog.close();
    this.refresh();
    this.chips.scrollLeft = 0;
  }

  private reset(): void {
    this.search.value = '';
    this.onlySaved = false;
    this.kind = 'all';
    this.choose(null);
  }

  private refresh(): void {
    if (this.refreshFrame) {
      cancelAnimationFrame(this.refreshFrame);
      this.refreshFrame = 0;
    }
    const query = this.search.value;
    const saved = this.onlySaved ? this.favorites : null;
    const { kind, group, topic } = this;
    const faces = this.library.select({ query, saved, kind, group, topic });
    this.clear.hidden = !query;
    this.kinds.select(this.kind, true);
    this.saved.replaceChildren(icon('star'), this.t(labels.star));
    this.saved.setAttribute('aria-pressed', String(this.onlySaved));
    this.categories.replaceChildren(icon('grid'), this.t(labels.directory));
    const chips: HTMLElement[] = [];
    if (group) {
      const parent = button(this.t(groups[group]), () => this.choose(null), 'kao-chip selected');
      parent.append(icon('close'));
      chips.push(parent);
      if (topic) {
        const sub = button(this.t(topic.names), () => this.choose(group), 'kao-chip selected');
        sub.append(icon('close'));
        chips.push(sub);
      } else {
        for (const sub of this.library.topics.filter(t => t.group === group && this.visible(t))) {
          chips.push(button(this.t(sub.names), () => this.choose(group, sub), 'kao-chip'));
        }
      }
    } else {
      for (const key of groupKeys) {
        if (this.library.topics.some(t => t.group === key && this.visible(t))) {
          chips.push(button(this.t(groups[key]), () => this.choose(key), 'kao-chip'));
        }
      }
    }
    this.chips.replaceChildren(...chips);
    this.empty.hidden = !!faces.length;
    this.grid.frame.hidden = !faces.length;
    this.grid.seek.parentElement!.hidden = !faces.length;
    this.total.textContent = faces.length.toLocaleString() + ' ' + messages(this.locale).ui.sections.kaomoji;
    if (!faces.length) {
      const message = saved && !saved.size ? labels.noStars : labels.empty;
      this.empty.replaceChildren(element('span', 'kao-empty-face', '(・_・?)'), element('p', '', this.t(message)),
        button(this.t(labels.reset), () => this.reset(), 'pill-button'));
    }
    this.grid.show(faces, JSON.stringify([group, topic?.id, kind, query.trim(), this.onlySaved]));
  }

  private visible(topic: Topic): boolean {
    return topic.ids.some(id => this.library.includes(id, this.kind, this.onlySaved ? this.favorites : null));
  }

  private browse(group: Group | null): void {
    const header = element('div', 'kao-heading');
    const list = element('div', 'kao-directory');
    const title = group ? this.t(groups[group]) : this.t(labels.directory);
    const close = iconButton('close', () => this.dialog.close(), 'close-button');
    setIconLabel(close, messages(this.locale).ui.close);
    if (group) header.append(button('‹ ' + this.t(labels.directory), () => this.browse(null), 'kao-back'));
    header.append(element('h2', '', title), close);
    const allLabel = this.t(labels.all);
    const all = button(group ? messages(this.locale).ui.withNote(allLabel, title) : allLabel, () => this.choose(group), 'kao-choice');
    list.append(all);
    if (group) {
      const topics = this.library.topics.filter(t => t.group === group && this.visible(t));
      topics.sort((a, b) => this.t(a.names).localeCompare(this.t(b.names), this.locale));
      for (const topic of topics) {
        const choice = button(this.t(topic.names), () => this.choose(group, topic), 'kao-choice');
        choice.setAttribute('aria-pressed', String(topic === this.topic));
        list.append(choice);
      }
    } else {
      list.classList.add('kao-groups');
      for (const key of groupKeys) {
        if (!this.library.topics.some(t => t.group === key && this.visible(t))) continue;
        const choice = button(this.t(groups[key]), () => this.browse(key), 'kao-choice');
        const sample = element('span', '', samples[key]);
        sample.setAttribute('aria-hidden', 'true');
        choice.prepend(sample);
        list.append(choice);
      }
    }
    this.showDialog(title, header, list);
    all.focus({ preventScroll: true });
  }

  private goToNumber(): void {
    const form = element('form', 'kao-jump');
    const title = this.t(labels.number);
    const field = input('number', 'number-field');
    field.inputMode = 'numeric';
    field.required = true;
    field.min = '1';
    field.max = String(this.grid.count);
    field.value = String(this.grid.current);
    field.setAttribute('aria-label', title);
    const submit = element('button', 'pill-button prominent', this.t(labels.go));
    submit.type = 'submit';
    const close = iconButton('close', () => this.dialog.close(), 'close-button');
    setIconLabel(close, messages(this.locale).ui.close);
    const header = element('div', 'kao-heading');
    header.append(element('h2', '', title), close);
    form.append(field, ' / ' + this.grid.count.toLocaleString(), submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.dialog.close();
      this.grid.jump(field.valueAsNumber - 1, true);
    });
    this.showDialog(title, header, form);
    field.focus();
    field.select();
  }

  private card({ text, lines, topic }: Face): HTMLElement {
    const item = element('div', 'kao-card');
    const copy = button('', () => void this.copy(text), 'kao-copy');
    const glyph = element('span', 'kao-text', text);
    if (lines > 1) glyph.classList.add('kao-multi');
    copy.append(glyph);
    const ui = messages(this.locale).ui;
    setIconLabel(copy, ui.copy + ' ' + text);
    const link = button(this.t(topic.names), () => this.choose(topic.group, topic), 'kao-topic');
    link.title = this.t(groups[topic.group]) + ' / ' + this.t(topic.names);
    const update = (): void => {
      const selected = this.favorites.has(text);
      star.setAttribute('aria-pressed', String(selected));
      setIconLabel(star, this.t(selected ? labels.remove : labels.save) + ' ' + text);
    };
    const star = iconButton('star', () => {
      if (this.favorites.has(text)) this.favorites.delete(text);
      else this.favorites.add(text);
      try { localStorage.setItem(favoriteKey, JSON.stringify([...this.favorites])); }
      catch { this.toast(this.t(labels.temporary), true); }
      if (this.onlySaved) this.refresh();
      else update();
    }, 'kao-star');
    update();
    item.append(copy, link, star);
    return item;
  }

  private async copy(text: string): Promise<void> {
    const request = ++this.copyRequest;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (request !== this.copyRequest) return;
      const ui = messages(this.locale).ui;
      const field = element('textarea', 'kao-manual');
      field.value = text;
      field.readOnly = true;
      field.rows = text.split('\n').length + 1;
      this.showDialog(ui.copy, element('p', '', ui.clipboardWriteDenied), field,
        button(ui.close, () => this.dialog.close(), 'pill-button'));
      field.focus();
      field.select();
      return;
    }
    if (request === this.copyRequest) this.toast(this.t(labels.copied));
  }
}

let styles: Promise<void> | undefined;
function loadStyles(): Promise<void> {
  return styles ??= new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./library.css', import.meta.url).href;
    link.onload = () => resolve();
    link.onerror = () => { link.remove(); styles = undefined; reject(new Error('Kaomoji stylesheet unavailable')); };
    document.head.append(link);
  });
}

export async function mount(root: HTMLElement, tools: HTMLElement, toast: Toast): Promise<KaomojiPage> {
  const [data] = await Promise.all([
    fetch(new URL('./library.json', import.meta.url)).then(response => {
      if (!response.ok) throw new Error('Kaomoji data unavailable');
      return response.json() as Promise<Data>;
    }),
    loadStyles(),
  ]);
  return new KaomojiPage(root, tools, new Library(data), toast);
}
