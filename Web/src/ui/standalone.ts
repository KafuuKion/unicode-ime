import type { AppModel } from '../state/model.js';
import type { Result } from './result.js';
import type { LocaleId, messages } from '../localization.js';
import { button, element } from './dom.js';

const modules = {
  kaomoji: () => import('../kaomoji/page.js'),
  typesetting: () => import('../typesetting/page.js'),
  art: () => import('../art/page.js'),
  choyen: () => import('../choyen/page.js'),
};
export type StandaloneSection = keyof typeof modules;
export const standaloneSections = Object.keys(modules) as StandaloneSection[];

export function isStandalone(section: string): section is StandaloneSection {
  return Object.hasOwn(modules, section);
}

export function sectionFromHash(hash: string): StandaloneSection | null {
  const id = hash.slice(1);
  return hash.startsWith('#') && isStandalone(id) ? id : null;
}

export interface EditorHost {
  readonly model: AppModel;
  save(): void;
  update(): void;
}

interface Page {
  readonly layoutPreview?: HTMLElement;
  layoutResult?(): Result;
  localize(locale: LocaleId): void;
  setActive?(active: boolean): void;
  toStart?(): void;
}

/** Keep each tool's DOM and edits across switches, including switches during import. */
export class StandaloneView {
  readonly root: HTMLElement;
  readonly tools: HTMLElement;
  private readonly status = element('p', 'section-label');
  private readonly retry = button('', () => void this.load(), 'pill-button');
  private active = false;
  private state: 'idle' | 'loading' | 'failed' | 'ready' = 'idle';
  private page?: Page;

  constructor(readonly id: StandaloneSection, private readonly host: EditorHost & {
    readonly locale: LocaleId;
    readonly text: ReturnType<typeof messages>;
    toast(text: string, error?: boolean): void;
    decorate(root: HTMLElement): void;
  }) {
    this.root = element('section', id === 'kaomoji' ? id : id + '-page');
    this.tools = element('div', id + '-tools');
    this.root.hidden = this.tools.hidden = true;
    this.status.setAttribute('role', 'status');
  }

  show(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    this.root.hidden = this.tools.hidden = !active;
    this.page?.setActive?.(active);
    if (active && this.state === 'idle') void this.load();
  }

  get preview(): HTMLElement | undefined { return this.page?.layoutPreview; }
  result(): Result | undefined { return this.page?.layoutResult?.(); }

  toStart(): void { this.page?.toStart?.(); }

  localize(): void {
    this.page?.localize(this.host.locale);
    const ui = this.host.text.ui;
    this.status.textContent = this.state === 'failed' ? ui[`${this.id}Error`] : ui[`${this.id}Loading`];
    this.retry.textContent = ui.retry;
  }

  private async load(): Promise<void> {
    if (this.state === 'loading') return;
    this.state = 'loading';
    this.localize();
    this.root.replaceChildren(this.status);
    try {
      const { mount } = await modules[this.id]();
      const page: Page = await mount(this.root, this.tools, (text, error) => this.host.toast(text, error), this.host);
      this.status.remove();
      page.localize(this.host.locale);
      page.setActive?.(this.active);
      if (this.id === 'kaomoji') this.host.decorate(this.root);
      this.page = page;
      this.state = 'ready';
      if (this.active && page.layoutPreview) this.host.update();
    } catch {
      this.tools.replaceChildren();
      this.state = 'failed';
      this.localize();
      this.root.replaceChildren(this.status, this.retry);
    }
  }
}
