// Settings: a glass sheet anchored to its trigger, with translucent groups and glass controls.
import { LOCALE_IDS, localeName, type LocaleId, type messages } from '../localization.js';
import type { AppModel } from '../state/model.js';
import { APPEARANCE_STYLES, type AppearanceStyle, type ThemePreference } from '../state/preferences.js';
import { button, element, field, iconButton, input, layerVisibility, option, paintSlider, reducedMotion, segmented, setIconLabel, slider, type Segmented } from './dom.js';
import { disclosure, expand } from './motion.js';

type Text = ReturnType<typeof messages>;

export interface SettingsHost {
  readonly model: AppModel;
  readonly text: Text;
  save(): void;
  setTheme(theme: ThemePreference): void;
  setAppearance(appearance: AppearanceStyle): void;
  setBlur(radius: number): void;
  setLocale(locale: LocaleId): void;
  checkForUpdate(manual: boolean): Promise<void>;
  downloadHanDictionaries(): Promise<void>;
  hideUpdate(): void;
  /** Called when the panel starts opening or closing. */
  changed(open: boolean): void;
  fallbackFocus(): HTMLElement;
}

const BLUR_MAX = 42;

export class SettingsPanel {
  readonly root = element('section', 'settings glass');
  private readonly showPanel = layerVisibility(this.root);
  private readonly title = element('h2', 'settings-title');
  private readonly close = iconButton('close', () => this.setOpen(false), 'close-button');
  private readonly theme: Segmented<ThemePreference>;
  private readonly themeLabel = element('span', 'field-label');
  private readonly design: Segmented<AppearanceStyle>;
  private readonly designLabel = element('span', 'field-label');
  private readonly blurLabel = element('span', 'field-label');
  private readonly blurSlider = slider(0, BLUR_MAX);
  private readonly blurInput = input('number', 'number-field');
  private readonly language = element('select');
  private readonly languageLabel = element('span', 'field-label');
  private readonly autoUpdate = input('checkbox', 'switch');
  private readonly autoUpdateLabel = element('span', 'field-label');
  private readonly manualUpdate = button('', () => void this.checkForUpdates(), 'pill-button');
  private readonly downloadDictionaries = button('', () => void this.downloadAllDictionaries(), 'pill-button');
  private readonly dictionaryStatus = element('p', 'settings-action-status');
  private readonly dictionaryPanel = disclosure(this.dictionaryStatus);
  private readonly limitLabel = element('span', 'field-label');
  private readonly limitInput = input('number', 'number-field');
  private readonly credits = element('div', 'settings-credits');
  private readonly creditsTitle = element('button', 'field credits-toggle');
  private readonly creditsList = element('div', 'credits-list');
  private readonly footnote = element('p', 'settings-footnote');
  private returnFocus: HTMLElement | null = null;
  private open = false;
  private checkingUpdates = false;
  private dictionaryDownload: 'idle' | 'loading' | 'success' | 'failed' = 'idle';

  constructor(private readonly host: SettingsHost) {
    this.theme = segmented(['system', 'light', 'dark'] as const, value => {
      host.model.preferences.theme = value;
      host.save();
      host.setTheme(value);
      this.theme.select(value, true);
    });
    this.design = segmented(APPEARANCE_STYLES, value => {
      host.model.preferences.appearance = value;
      host.save();
      host.setAppearance(value);
      this.design.select(value, true);
    });
    const prefs = host.model.preferences;
    this.root.id = 'settings';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-labelledby', 'settings-title');
    this.root.inert = true;
    this.title.id = 'settings-title';

    this.blurInput.min = '0';
    this.blurInput.max = String(BLUR_MAX);
    this.blurInput.step = '1';
    this.blurInput.inputMode = 'numeric';
    const syncBlur = (value: number, updateInput: boolean, updateSlider: boolean): void => {
      const clamped = Math.min(BLUR_MAX, Math.max(0, Math.round(value)));
      prefs.blurRadiusPx = clamped;
      if (updateSlider) this.blurSlider.value = String(clamped);
      if (updateInput) this.blurInput.value = String(clamped);
      paintSlider(this.blurSlider);
      host.setBlur(clamped);
      host.save();
    };
    syncBlur(prefs.blurRadiusPx, true, true);
    this.blurSlider.addEventListener('input', () => syncBlur(Number(this.blurSlider.value), true, false));
    this.blurInput.addEventListener('input', () => {
      const value = Number(this.blurInput.value);
      if (this.blurInput.value !== '' && Number.isFinite(value) && value >= 0 && value <= BLUR_MAX) syncBlur(value, false, true);
    });
    this.blurInput.addEventListener('change', () => {
      const value = Number(this.blurInput.value);
      syncBlur(this.blurInput.value !== '' && Number.isFinite(value) ? value : 14, true, true);
    });

    for (const id of LOCALE_IDS) this.language.append(option(id, localeName(id)));
    this.language.value = prefs.locale;
    this.language.addEventListener('change', () => host.setLocale(this.language.value as LocaleId));

    this.autoUpdate.setAttribute('role', 'switch');
    this.autoUpdate.checked = prefs.autoUpdate;
    this.autoUpdate.addEventListener('change', () => {
      prefs.autoUpdate = this.autoUpdate.checked;
      host.save();
      if (prefs.autoUpdate) void host.checkForUpdate(false);
      else host.hideUpdate();
    });
    const actions = element('div', 'settings-actions');
    actions.append(this.manualUpdate, this.downloadDictionaries);
    this.dictionaryStatus.setAttribute('role', 'status');

    this.limitInput.min = '1';
    this.limitInput.max = '100';
    this.limitInput.step = '1';
    this.limitInput.inputMode = 'numeric';
    this.limitInput.value = String(prefs.fileLimitMiB);
    this.limitInput.addEventListener('change', () => {
      prefs.fileLimitMiB = Math.min(100, Math.max(1, Number(this.limitInput.value) || 1));
      this.limitInput.value = String(prefs.fileLimitMiB);
      host.save();
    });
    const header = element('header', 'settings-header');
    header.append(this.title, this.close);
    const themeRow = element('div', 'field stacked');
    this.themeLabel.id = 'settings-theme-label';
    this.theme.root.setAttribute('aria-labelledby', this.themeLabel.id);
    themeRow.append(this.themeLabel, this.theme.root);
    const designRow = element('div', 'field stacked');
    this.designLabel.id = 'settings-design-label';
    this.design.root.setAttribute('aria-labelledby', this.designLabel.id);
    designRow.append(this.designLabel, this.design.root);
    const blurRow = element('div', 'field stacked');
    const blurHead = element('div', 'field-head');
    blurHead.append(this.blurLabel, unit(this.blurInput, 'px'));
    blurRow.append(blurHead, this.blurSlider);
    // The body scrolls inside a fixed shell so the panel's rim and header stay put.
    const body = element('div', 'settings-body');
    const creditsPanel = disclosure(this.creditsList);
    creditsPanel.id = 'settings-credit-rows';
    this.creditsTitle.setAttribute('aria-controls', creditsPanel.id);
    this.creditsTitle.setAttribute('aria-expanded', 'false');
    this.credits.append(this.creditsTitle, creditsPanel);
    const revealCredits = (): void => {
      if (creditsPanel.inert || !this.open) return;
      const section = this.credits.getBoundingClientRect();
      const viewport = body.getBoundingClientRect();
      const distance = Math.min(section.top - viewport.top, section.bottom - viewport.bottom + 8);
      if (distance > 0) body.scrollBy({top: distance, behavior: reducedMotion() ? 'instant' : 'smooth'});
    };
    this.creditsTitle.addEventListener('click', () => {
      const open = creditsPanel.inert;
      this.creditsTitle.setAttribute('aria-expanded', String(open));
      expand(creditsPanel, open);
      if (open && reducedMotion()) revealCredits();
    });
    creditsPanel.addEventListener('transitionend', event => {
      if (event.target === creditsPanel && event.propertyName === 'grid-template-rows') revealCredits();
    });
    this.dictionaryPanel.classList.add('dictionary-panel');
    body.append(
      settingsGroup(designRow, themeRow, blurRow),
      settingsGroup(field(this.languageLabel, this.language)),
      settingsGroup(field(this.autoUpdateLabel, this.autoUpdate, 'switch-field'), actions, this.dictionaryPanel),
      settingsGroup(field(this.limitLabel, unit(this.limitInput, 'MiB'))),
      settingsGroup(this.credits),
      this.footnote,
    );
    this.root.append(header, body);
    this.theme.select(prefs.theme, false);
    this.design.select(prefs.appearance, false);
    this.localize();
  }

  get isOpen(): boolean { return this.open; }

  localize(): void {
    const ui = this.host.text.ui;
    this.title.textContent = ui.settings;
    setIconLabel(this.close, ui.close);
    this.themeLabel.textContent = ui.theme;
    this.theme.setLabels({ system: ui.themeSystem, light: ui.themeLight, dark: ui.themeDark });
    this.designLabel.textContent = ui.design;
    this.design.setLabels({ liquidGlass: ui.designLiquidGlass, snowMiku: ui.designSnowMiku });
    this.blurLabel.textContent = ui.blurAmount;
    this.blurSlider.setAttribute('aria-label', ui.blurAmount);
    this.blurInput.setAttribute('aria-label', ui.blurAmount);
    this.languageLabel.textContent = ui.language;
    this.language.value = this.host.model.preferences.locale;
    this.autoUpdateLabel.textContent = ui.autoUpdate;
    this.renderActions();
    this.limitLabel.textContent = ui.maximumFileSize;
    this.creditsTitle.textContent = ui.credits.title;
    this.creditsList.replaceChildren(...creditRows(this.host.text));
    this.footnote.textContent = ui.preferencesHelp;
  }

  private renderActions(): void {
    const ui = this.host.text.ui;
    this.manualUpdate.textContent = this.checkingUpdates ? ui.checkingUpdate : ui.manualUpdate;
    this.manualUpdate.disabled = this.checkingUpdates;

    const state = this.dictionaryDownload;
    this.downloadDictionaries.textContent = state === 'failed' ? ui.retryDictionaryDownload : ui.downloadAllDictionaries;
    this.downloadDictionaries.disabled = state === 'loading';
    expand(this.dictionaryPanel, state !== 'idle');
    this.dictionaryStatus.dataset.state = state;
    const status = {
      idle: '',
      loading: ui.downloadingAllDictionaries,
      success: ui.downloadAllDictionariesSuccess,
      failed: ui.downloadAllDictionariesFailed,
    }[state];
    if (this.dictionaryStatus.textContent !== status) this.dictionaryStatus.textContent = status;
  }

  private async checkForUpdates(): Promise<void> {
    if (this.checkingUpdates) return;
    this.checkingUpdates = true;
    this.renderActions();
    try {
      await this.host.checkForUpdate(true);
    } finally {
      this.checkingUpdates = false;
      this.renderActions();
    }
  }

  private async downloadAllDictionaries(): Promise<void> {
    if (this.dictionaryDownload === 'loading') return;
    this.dictionaryDownload = 'loading';
    this.renderActions();
    try {
      await this.host.downloadHanDictionaries();
      this.dictionaryDownload = 'success';
    } catch {
      this.dictionaryDownload = 'failed';
    }
    this.renderActions();
  }

  setOpen(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    if (open) {
      this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.root.inert = false;
      this.showPanel(true);
      this.host.changed(true);
      queueMicrotask(() => { if (this.open) this.close.focus({ preventScroll: true }); });
      return;
    }
    // Only move focus back when it was inside the panel; a tap on navigation keeps its own focus.
    const active = document.activeElement;
    const restore = !active || active === document.body || this.root.contains(active);
    this.showPanel(false);
    this.root.inert = true;
    this.host.changed(false);
    const target = this.returnFocus;
    this.returnFocus = null;
    if (restore) {
      const usable = target?.isConnected && !(target instanceof HTMLButtonElement && target.disabled) && !target.closest('[inert], [hidden]');
      (usable && target ? target : this.host.fallbackFocus()).focus({ preventScroll: true });
    }
  }
}

function settingsGroup(...rows: HTMLElement[]): HTMLDivElement {
  const node = element('div', 'settings-group');
  node.append(...rows);
  return node;
}

function creditRows(text: Text): HTMLElement[] {
  const labels = text.ui.credits;
  const credit = text.ui.withNote;
  const link = (title: string, url: string): HTMLAnchorElement => {
    const anchor = element('a', 'credit-link', title);
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    const arrow = element('span', '', '\u00a0↗');
    arrow.setAttribute('aria-hidden', 'true');
    anchor.append(arrow);
    return anchor;
  };
  const row = (title: string, ...content: (HTMLElement | string)[]): HTMLElement => {
    const section = element('div', 'credit-row');
    section.append(element('h3', '', title), ...content);
    return section;
  };
  return [
    row(labels.author, '香風基音 @KafuuKion'),
    row(labels.photo, credit('© 香風基音 @KafuuKion', labels.photoLicense)),
    row(text.ui.sections.styles, link('Unicode Toys', 'https://qaz.wtf/u/')),
    row(text.ui.frame.title, link(credit('echo-sd', 'SATOH Fumiyasu'), 'https://github.com/fumiyas/home-commands/blob/master/echo-sd')),
    row(text.ui.sections.choyen, link('yurafuca / rare25', 'https://github.com/yurafuca/5000choyen'),
      link('ISC / Noto (SIL OFL 1.1)', './assets/choyen/NOTICE.txt')),
    row(labels.kaomoji, link(credit('顔文字屋 / 顔文字館', 'MIT'), './assets/kaomoji/NOTICE.txt')),
    row('OpenCC 1.4.1', link('Apache License 2.0', './OpenCC-LICENSE.txt')),
    row('Unicode', link('Unicode License v3', './OpenCC-LICENSE.txt')),
    row(text.codecs.emoji,
      link('Paul Butler', 'https://paulbutler.org/2025/smuggling-arbitrary-data-through-an-emoji/'),
      link(credit('Bad Apple', 'kevinlinxc'), 'https://github.com/kevinlinxc/badapple-in-an-emoji')),
    row(labels.standards, link('WHATWG Encoding', 'https://encoding.spec.whatwg.org/'), link('WHATWG URL', 'https://url.spec.whatwg.org/')),
    row(labels.inspiration, link(text.ui.designSnowMiku + ' 2026', 'https://snowmiku.com/2026/'), element('span', '', labels.design), element('span', '', labels.visual)),
  ];
}

/** Number field with a trailing unit, read as one control. */
function unit(control: HTMLInputElement, suffix: string): HTMLSpanElement {
  const node = element('span', 'unit-field');
  node.append(control, element('span', 'unit', suffix));
  return node;
}
