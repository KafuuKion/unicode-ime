// Application shell: owns the model, wires navigation, the editor, the catalog, results, and overlays.
// Views own their nodes and update in place; this class only routes state between them.
import type { ArtPage } from '../art/page.js';
import { downloadAllHanDictionaries } from '../core/han.js';
import type { KaomojiPage } from '../kaomoji/page.js';
import { messages, type LocaleId } from '../localization.js';
import { AppModel, type SectionId } from '../state/model.js';
import { savePreferences, type AppearanceStyle, type ThemePreference } from '../state/preferences.js';
import { CodecsView, StylesView, TransformationsView, type CatalogHost, type SectionView } from './catalog.js';
import { actionButton, button, containTab, element, icon, iconButton, isEditableTarget, isTextInputTarget, layerVisibility, reducedMotion, setActionLabel, setIconLabel } from './dom.js';
import { LayoutSync, trackScrollEdge } from './layout.js';
import { PageFade } from './motion.js';
import { SectionNavigation } from './navigation.js';
import { Toast, UpdateController } from './notices.js';
import { computeResult } from './result.js';
import { FullResult, ResultSurface } from './results.js';
import { SettingsPanel } from './settings.js';

type StandaloneSection = 'kaomoji' | 'art';

function isStandalone(section: SectionId): section is StandaloneSection {
  return section === 'kaomoji' || section === 'art';
}

function sectionFromHash(hash: string): StandaloneSection | null {
  if (hash === '#kaomoji') return 'kaomoji';
  if (hash === '#art') return 'art';
  return null;
}

// The canvas of each design, which the status bar continues; index.html restores the same pair at startup.
const THEME_COLORS = {
  liquidGlass: { light: '#edf3f2', dark: '#141b1b' },
  snowMiku: { light: '#fff8f0', dark: '#22232e' },
} as const satisfies Record<AppearanceStyle, Record<'light' | 'dark', string>>;
type ResolvedTheme = 'light' | 'dark';
const APPEARANCE_ATTRIBUTES: Record<AppearanceStyle, string> = { liquidGlass: 'liquid-glass', snowMiku: 'snow-miku' };

/** A design's decoration: its scenery behind the page, and the small pieces it pins to cards. */
export interface Scenery {
  show(): void;
  hide(): void;
  /** Adds the card decoration inside `root`; safe to repeat. */
  decorate(root: HTMLElement): void;
}

function paintStatusBar(appearance: AppearanceStyle, theme: ResolvedTheme): void {
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[appearance][theme]);
}

const SVG = 'http://www.w3.org/2000/svg';

function svgNode<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Readonly<Record<string, string>>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

/** The app icon in miniature: a "U" carrying two combining dots, glazed like the dock's beads. */
function brandMark(): SVGSVGElement {
  const svg = svgNode('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true', focusable: 'false', class: 'brand-mark' });
  const gloss = svgNode('linearGradient', { id: 'brand-gloss', x1: '0', y1: '0', x2: '0', y2: '1' });
  gloss.append(
    svgNode('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '.34' }),
    svgNode('stop', { offset: '.55', 'stop-color': '#fff', 'stop-opacity': '0' }),
  );
  const defs = svgNode('defs', {});
  defs.append(gloss);
  svg.append(
    defs,
    svgNode('rect', { width: '32', height: '32', rx: '8.5', class: 'brand-tile' }),
    svgNode('rect', { width: '32', height: '32', rx: '8.5', class: 'brand-gloss' }),
    svgNode('rect', { x: '.5', y: '.5', width: '31', height: '31', rx: '8', class: 'brand-edge' }),
    svgNode('path', { d: 'M10.5 13v5.25a5.5 5.5 0 0 0 11 0V13', class: 'brand-letter' }),
    svgNode('circle', { cx: '13', cy: '8.5', r: '1.75', class: 'brand-dot' }),
    svgNode('circle', { cx: '19', cy: '8.5', r: '1.75', class: 'brand-dot' }),
  );
  return svg;
}

export class UnicodeImeApp implements CatalogHost {
  readonly model = new AppModel();
  private readonly navigation = element('aside', 'navigation');
  private readonly sections = new SectionNavigation(section => this.setSection(section), open => {
    if (open) this.settings.setOpen(false);
    this.syncOverlays();
  });
  private readonly panelScrim = element('div', 'scrim settings-scrim');
  private readonly showScrim = layerVisibility(this.panelScrim);
  private readonly settingsTrigger = button('', () => this.settings.setOpen(!this.settings.isOpen), 'settings-trigger');
  private readonly settingsTriggerLabel = element('span', 'nav-label');
  private readonly main = element('main', 'main');
  private readonly pageFade = new PageFade(this.main);
  private readonly title = element('h1', 'page-title');
  private readonly toolbar = element('div', 'toolbar');
  private readonly undoButton = iconButton('undo', () => this.history('undo'));
  private readonly redoButton = iconButton('redo', () => this.history('redo'));
  private readonly scrollBottomButton = iconButton('bottom', () => this.scrollToBottom());
  private readonly editor = element('section', 'editor');
  private readonly editorLabel = element('span');
  private readonly editorCard = element('div', 'editor-card');
  private readonly textarea = element('textarea', 'editor-input');
  private readonly readClipboardButton = actionButton('clipboard', () => void this.readClipboard(), 'read-clipboard');
  private readonly dropHint = element('span', 'drop-hint');
  private readonly catalog = element('div', 'catalog');
  private readonly library = element('section', 'kaomoji');
  private readonly libraryTools = element('div', 'kaomoji-tools');
  private kaomoji: KaomojiPage | null = null;
  private libraryLoading = false;
  private readonly art = element('section', 'art-page');
  private readonly artTools = element('div', 'art-tools');
  private readonly artMessage = element('p', 'section-label');
  private readonly artRetry = button('', () => void this.loadArt(), 'pill-button');
  private artPage: ArtPage | null = null;
  private artStatus: 'idle' | 'loading' | 'failed' = 'idle';
  private editorSection: Exclude<SectionId, StandaloneSection> = 'styles';
  private editorScroll = 0;
  private readonly dock = element('section', 'result-dock glass');
  private readonly dockSurface: ResultSurface;
  private readonly full: FullResult;
  private readonly settings: SettingsPanel;
  private readonly toast = new Toast();
  private readonly updates: UpdateController;
  private readonly views = new Map<SectionId, SectionView>();
  private shownSection: SectionId | null = null;
  private presented = false;
  private dragDepth = 0;
  private themeMorphTimer = 0;
  private scenery: Scenery | null = null;
  private sceneryLoad: Promise<void> | null = null;

  get text(): ReturnType<typeof messages> { return messages(this.locale); }
  private get locale(): LocaleId { return this.model.preferences.locale; }

  constructor(private readonly root: HTMLElement) {
    // Hosts read `text` through getters so a locale change is visible to every view.
    const host = this;
    const handlers = {
      copy: () => void this.copyResult(),
      replace: () => this.replaceResult(),
      clear: () => this.clearInput(),
      full: () => this.openResult(),
      close: () => this.full.close(),
    };
    this.dockSurface = new ResultSurface(this.dock, 'result-title', ['copy', 'replace', 'clear', 'full'], handlers);
    this.full = new FullResult(handlers, {
      anchor: () => {
        const rect = this.dock.getBoundingClientRect();
        return rect.height > 0 ? { rect, output: this.dockSurface.output } : null;
      },
      changed: () => this.syncOverlays(),
      fallbackFocus: () => this.textarea,
    });
    this.settings = new SettingsPanel({
      model: this.model,
      get text() { return host.text; },
      save: () => this.save(),
      setTheme: theme => this.applyTheme(theme, true),
      setAppearance: appearance => this.applyAppearance(appearance),
      setBlur: radius => document.documentElement.style.setProperty('--blur-radius', `${radius}px`),
      setLocale: locale => { this.model.preferences.locale = locale; this.save(); this.localize(); },
      checkForUpdate: manual => this.updates.check(manual),
      downloadHanDictionaries: async () => {
        await downloadAllHanDictionaries();
        await this.restoreHanResult(true);
      },
      hideUpdate: () => this.updates.setVisible(false),
      changed: open => {
        if (open) this.sections.close();
        this.syncOverlays();
      },
      fallbackFocus: () => this.settingsTrigger,
    });
    this.updates = new UpdateController({
      get text() { return host.text; },
      preferences: this.model.preferences,
      toast: (text, error) => this.toast.show(text, error),
    });
    this.build();
    this.applyTheme(this.model.preferences.theme, false);
    this.applyAppearance(this.model.preferences.appearance);
    this.model.activeSection = sectionFromHash(location.hash) ?? this.model.activeSection;
    this.localize();
    new LayoutSync(this.root, this.navigation, this.dock, keyboard => {
      this.dock.classList.remove('presenting');
      if (keyboard) this.sections.close();
    }, () => this.full.relayout());
  }

  attachServiceWorker(registration: ServiceWorkerRegistration): void {
    this.updates.attach(registration);
  }

  save(): void { savePreferences(this.model.preferences); }

  restoreHanResult(afterBulkDownload = false): Promise<void> | null {
    const pending = this.model.restoreHanDictionary(afterBulkDownload);
    this.updateWhenHanSettles(pending);
    return pending;
  }

  convertHanResult(): void {
    this.updateWhenHanSettles(this.model.prepareHanDictionary());
  }

  private updateWhenHanSettles(pending: Promise<void> | null): void {
    this.update();
    void pending?.then(() => {
      if (this.model.activeSection === 'transformations' && this.model.selectedTransformation === 'hanConvert') this.update();
    });
  }

  openResult(): void { this.full.open(); }
  private build(): void {
    this.root.className = 'app-shell';
    const brand = element('div', 'brand');
    brand.append(brandMark(), element('span', 'visually-hidden', 'Unicode IME'));
    this.settingsTrigger.dataset.settingsTrigger = '';
    this.settingsTrigger.setAttribute('aria-controls', 'settings');
    this.settingsTrigger.setAttribute('aria-expanded', 'false');
    this.settingsTrigger.append(icon('settings'), this.settingsTriggerLabel);
    this.navigation.append(brand, this.sections.root, this.sections.popup, this.settingsTrigger);

    const header = element('header', 'page-header');
    this.toolbar.append(this.undoButton, this.redoButton, this.scrollBottomButton);
    header.append(this.title, this.toolbar, this.libraryTools, this.artTools);
    this.artMessage.setAttribute('role', 'status');
    this.buildEditor();
    this.dock.setAttribute('aria-labelledby', 'result-title');
    this.dock.addEventListener('pointerdown', event => {
      // Keep the on-screen keyboard (and the text selection) while a result action is tapped.
      if (isTextInputTarget(document.activeElement) && event.target instanceof Element && event.target.closest('button')) event.preventDefault();
    });
    this.dock.addEventListener('animationend', event => { if (event.animationName === 'dock-in') this.dock.classList.remove('presenting'); });
    this.main.append(header, this.editor, this.catalog, this.dock, this.library, this.art);

    const notices = element('div', 'notices');
    notices.append(this.updates.root, this.toast.root);
    this.panelScrim.addEventListener('click', () => {
      if (this.sections.isOpen) this.sections.close(true);
      else this.settings.setOpen(false);
    });
    const edge = element('div', 'scroll-edge');
    edge.setAttribute('aria-hidden', 'true');
    trackScrollEdge(edge);
    this.root.append(edge, this.navigation, this.main, this.full.scrim, this.full.dialog, this.panelScrim, this.settings.root, notices);

    document.addEventListener('keydown', event => this.keyDown(event));
    // On touch and in Safari, tapping a result or style may keep the textarea focused.
    const commit = (): void => this.model.commitDraft();
    this.catalog.addEventListener('click', commit, true);
    window.addEventListener('pagehide', commit);
    document.addEventListener('visibilitychange', () => { if (document.hidden) commit(); });
    window.addEventListener('hashchange', () => {
      const section = sectionFromHash(location.hash);
      if (section) this.setSection(section, false);
      else if (!location.hash) this.setSection(this.editorSection, false);
    });
    document.addEventListener('paste', event => {
      if (isStandalone(this.model.activeSection) || isEditableTarget(event.target)) return;
      const value = event.clipboardData?.getData('text/plain');
      if (value === undefined) return;
      event.preventDefault();
      this.model.replaceDraft(value, 'Paste and Replace Input');
      this.syncText();
      this.update();
      this.toast.show(this.text.ui.textPasted);
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (this.model.preferences.theme === 'system') this.applyTheme('system', true);
    });
  }
  private buildEditor(): void {
    const textarea = this.textarea;
    this.editorLabel.id = 'editor-label';
    textarea.id = 'unicode-input';
    textarea.setAttribute('aria-labelledby', 'editor-label');
    textarea.rows = 3;
    textarea.spellcheck = false;
    textarea.value = this.model.draft;
    textarea.addEventListener('blur', () => this.model.commitDraft());
    textarea.addEventListener('copy', () => this.model.commitDraft());
    // A click in the empty area below the last line puts the caret at the end, like a native text view.
    textarea.addEventListener('mousedown', event => {
      if (event.button !== 0) return;
      const style = getComputedStyle(textarea);
      const mirror = document.createElement('div');
      mirror.style.cssText = `position:absolute;visibility:hidden;white-space:pre-wrap;word-break:break-word;font:${style.font};line-height:${style.lineHeight};padding:0;border:0;width:${textarea.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)}px;`;
      const value = textarea.value;
      mirror.textContent = (value.endsWith('\n') ? `${value} ` : value) || ' ';
      document.body.append(mirror);
      const textHeight = mirror.offsetHeight;
      mirror.remove();
      const rect = textarea.getBoundingClientRect();
      const textBottom = rect.top + parseFloat(style.paddingTop) + textHeight - textarea.scrollTop;
      if (event.clientY > textBottom) {
        event.preventDefault();
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(value.length, value.length);
      }
    });
    const syncSelection = (): void => {
      const before = this.model.selection;
      this.model.setSelection(textarea.selectionStart, textarea.selectionEnd);
      const after = this.model.selection;
      if (before?.start !== after?.start || before?.end !== after?.end || before?.revision !== after?.revision) this.update();
    };
    textarea.addEventListener('select', syncSelection);
    // A selection collapsed inside the editor (a click, an arrow key) returns the result to the entire input.
    // Focus leaving the editor keeps the last selection, so the result actions still apply to it.
    let selectionFrame = 0;
    document.addEventListener('selectionchange', () => {
      if (document.activeElement !== textarea || selectionFrame) return;
      selectionFrame = requestAnimationFrame(() => {
        selectionFrame = 0;
        if (document.activeElement === textarea) syncSelection();
      });
    });
    textarea.addEventListener('input', () => { this.model.replaceDraft(textarea.value, 'Edit Text'); this.update(); });
    textarea.addEventListener('beforeinput', event => {
      if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
      event.preventDefault();
      this.history(event.inputType === 'historyUndo' ? 'undo' : 'redo');
    });
    textarea.addEventListener('paste', () => setTimeout(() => this.toast.show(this.text.ui.textPasted), 0));
    // Scrolling past either end of the editor scrolls the page instead of stopping dead.
    textarea.addEventListener('wheel', event => {
      const atTop = textarea.scrollTop <= 0;
      const atBottom = textarea.scrollTop + textarea.clientHeight >= textarea.scrollHeight - 1;
      if (textarea.scrollHeight <= textarea.clientHeight || (atTop && event.deltaY < 0) || (atBottom && event.deltaY > 0)) {
        event.preventDefault();
        window.scrollBy({ top: event.deltaY, left: 0, behavior: 'auto' });
      }
    }, { passive: false });
    const head = element('header', 'editor-head');
    const title = element('h2', 'editor-label');
    title.append(icon('compose'), this.editorLabel);
    head.append(title, this.dropHint, this.readClipboardButton.button);
    this.editorCard.append(head, textarea);
    this.editor.append(this.editorCard);
    // Tapping the card outside its controls dismisses the keyboard instead of moving the caret.
    this.editorCard.addEventListener('pointerdown', event => {
      if (event.target === textarea || (event.target instanceof Element && event.target.closest('button, a, input, select, [role="button"]'))) return;
      if (document.activeElement === textarea) {
        event.preventDefault();
        textarea.blur();
      }
    });
    const accepts = (data: DataTransfer | null): boolean => {
      const types = Array.from(data?.types ?? []);
      return types.includes('Files') || types.includes('text/plain');
    };
    this.editorCard.addEventListener('dragenter', event => {
      if (!accepts(event.dataTransfer)) return;
      event.preventDefault();
      this.dragDepth += 1;
      this.editorCard.classList.add('drag-active');
    });
    this.editorCard.addEventListener('dragover', event => {
      if (!accepts(event.dataTransfer)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      this.editorCard.classList.add('drag-active');
    });
    this.editorCard.addEventListener('dragleave', event => {
      if (!accepts(event.dataTransfer)) return;
      this.dragDepth = Math.max(0, this.dragDepth - 1);
      if (this.dragDepth === 0) this.editorCard.classList.remove('drag-active');
    });
    this.editorCard.addEventListener('drop', event => {
      if (!accepts(event.dataTransfer)) return;
      event.preventDefault();
      this.dragDepth = 0;
      this.editorCard.classList.remove('drag-active');
      const file = event.dataTransfer?.files[0];
      if (file) {
        void this.importFile(file);
        return;
      }
      const value = event.dataTransfer?.getData('text/plain');
      if (!value) return;
      this.model.replaceDraft(value, 'Import Dropped Text');
      this.syncText();
      this.update();
      this.toast.show(this.text.ui.textDropped);
    });
  }
  /** Re-renders everything derived from the model. Cheap enough to run on every keystroke. */
  update(): void {
    const section = this.model.activeSection;
    if (this.shownSection !== section) {
      const browsing = section === 'kaomoji';
      const artOpen = section === 'art';
      const standalone = isStandalone(section);
      this.root.classList.toggle('browsing', browsing);
      this.root.classList.toggle('art-open', artOpen);
      this.editor.hidden = this.catalog.hidden = this.dock.hidden = this.toolbar.hidden = standalone;
      this.library.hidden = this.libraryTools.hidden = !browsing;
      this.art.hidden = this.artTools.hidden = !artOpen;
      if (this.shownSection === 'art' || artOpen) this.artPage?.setActive(artOpen);
      const animate = this.shownSection !== null;
      this.shownSection = section;
      this.title.textContent = this.text.ui.sections[section];
      this.sections.setCurrent(section, animate);
    }
    if (section === 'kaomoji') {
      if (!this.kaomoji && !this.libraryLoading) void this.loadLibrary();
      return;
    }
    if (section === 'art') {
      if (this.artStatus === 'idle' && !this.artPage) void this.loadArt();
      return;
    }
    let view = this.views.get(section);
    if (!view) {
      view = section === 'styles' ? new StylesView(this) : section === 'transformations' ? new TransformationsView(this) : new CodecsView(this);
      this.views.set(section, view);
    }
    if (this.catalog.firstElementChild !== view.root) {
      this.catalog.replaceChildren(view.root);
      this.scenery?.decorate(view.root);
    }
    view.update();
    const result = computeResult(this.model, this.locale);
    this.dockSurface.render(result, this.text, this.model.draft);
    if (this.full.isOpen) this.full.surface.render(result, this.text, this.model.draft);
    const canUndo = this.model.canUndo;
    const canRedo = this.model.canRedo;
    if (this.undoButton.disabled === canUndo) this.undoButton.disabled = !canUndo;
    if (this.redoButton.disabled === canRedo) this.redoButton.disabled = !canRedo;
    if (!this.presented) {
      this.presented = true;
      if (!reducedMotion()) this.dock.classList.add('presenting');
    }
  }

  /** Content behind an open surface is inert; navigation chrome always stays usable. */
  private syncOverlays(): void {
    const settings = this.settings.isOpen;
    const result = this.full.dialog.open;
    const panel = settings || this.sections.isOpen;
    this.showScrim(panel);
    for (const node of [this.editor, this.catalog, this.dock, this.library, this.libraryTools, this.art, this.artTools]) node.inert = panel || result;
    this.full.dialog.inert = panel;
    this.dock.classList.toggle('concealed', result);
    this.settingsTrigger.setAttribute('aria-expanded', String(settings));
    this.root.classList.toggle('overlay-open', panel || result);
    if (result && !isStandalone(this.model.activeSection)) this.full.surface.render(computeResult(this.model, this.locale), this.text, this.model.draft);
  }

  private async loadLibrary(): Promise<void> {
    this.libraryLoading = true;
    this.library.replaceChildren(element('p', 'section-label', this.text.ui.kaomojiLoading));
    try {
      const { mount } = await import('../kaomoji/page.js');
      this.kaomoji = await mount(this.library, this.libraryTools, (text, error) => this.toast.show(text, error));
      this.kaomoji.localize(this.locale);
      this.scenery?.decorate(this.library);
    } catch {
      const ui = this.text.ui;
      this.library.replaceChildren(element('p', 'section-label', ui.kaomojiError),
        button(ui.kaomojiRetry, () => void this.loadLibrary(), 'pill-button'));
    } finally {
      this.libraryLoading = false;
    }
  }

  private async loadArt(): Promise<void> {
    if (this.artStatus === 'loading') return;
    this.artStatus = 'loading';
    this.localizeArtStatus();
    this.art.replaceChildren(this.artMessage);
    try {
      const { mount } = await import('../art/page.js');
      const page = await mount(this.art, this.artTools, (text: string, error?: boolean) => this.toast.show(text, error));
      this.artMessage.remove();
      page.localize(this.locale);
      page.setActive(this.model.activeSection === 'art');
      this.artPage = page;
      this.artStatus = 'idle';
    } catch {
      this.artTools.replaceChildren();
      this.artStatus = 'failed';
      this.localizeArtStatus();
      this.art.replaceChildren(this.artMessage, this.artRetry);
    }
  }

  private localizeArtStatus(): void {
    const ui = this.text.ui;
    this.artMessage.textContent = this.artStatus === 'failed' ? ui.artError : ui.artLoading;
    this.artRetry.textContent = ui.artRetry;
  }

  private setSection(section: SectionId, updateUrl = true): void {
    this.model.commitDraft();
    this.sections.close();
    this.settings.setOpen(false);
    const previous = this.model.activeSection;
    const same = previous === section;
    if (!same && this.full.isOpen) this.full.close();
    const swap = (): void => this.displaySection(section, updateUrl);
    if (isStandalone(previous) || isStandalone(section)) {
      this.pageFade.show(swap, same);
      return;
    }
    // The toolbar, editor and result dock stay mounted at full opacity. Text
    // Styles and Transformations also share the first Restore Text card.
    const sharedRestore = previous !== 'escapes' && section !== 'escapes';
    this.pageFade.show(swap, same, () => sharedRestore
      ? [this.title, ...this.catalog.querySelectorAll<HTMLElement>('.catalog-view > .group')]
      : [this.title, this.catalog]);
  }

  private displaySection(section: SectionId, updateUrl: boolean): void {
    const previous = this.model.activeSection;
    const same = previous === section;
    const standalone = isStandalone(section);
    const wasStandalone = isStandalone(previous);
    const focus = document.activeElement;
    if (!same && (standalone || wasStandalone) && (this.main.contains(focus) || this.full.dialog.contains(focus))) {
      this.sections.focusSection(section);
    }
    if (standalone && !wasStandalone) this.editorScroll = window.scrollY;
    if (!standalone) this.editorSection = section;
    this.model.activeSection = section;
    if (updateUrl && !same && (standalone || wasStandalone)) {
      const url = new URL(location.href);
      url.hash = standalone ? section : '';
      window.history.replaceState(window.history.state, '', url);
    }
    this.restoreHanResult();
    if (!standalone && wasStandalone) window.scrollTo(0, this.editorScroll);
    if (standalone && (!same || section === 'kaomoji')) {
      this.full.close();
      window.scrollTo(0, 0);
      if (same) this.kaomoji?.toStart();
    } else if (same) window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  private localize(): void {
    const ui = this.text.ui;
    document.documentElement.lang = this.locale;
    document.title = 'Unicode IME';
    this.navigation.setAttribute('aria-label', ui.applicationSections);
    this.sections.localize(ui);
    this.settingsTriggerLabel.textContent = ui.settings;
    this.settingsTrigger.setAttribute('aria-label', ui.settings);
    setIconLabel(this.undoButton, ui.undo);
    setIconLabel(this.redoButton, ui.redo);
    setIconLabel(this.scrollBottomButton, ui.scrollBottom);
    setActionLabel(this.readClipboardButton, ui.readClipboard);
    this.editorLabel.textContent = ui.input;
    this.textarea.setAttribute('aria-label', ui.unicodeInput);
    this.dropHint.textContent = ui.pasteOrDrop;
    this.title.textContent = ui.sections[this.model.activeSection];
    this.dockSurface.localize(this.text);
    this.full.surface.localize(this.text);
    this.settings.localize();
    this.updates.localize();
    this.kaomoji?.localize(this.locale);
    this.artPage?.localize(this.locale);
    this.localizeArtStatus();
    // Catalog views bake localized names into their rows; rebuild them for the new language.
    this.views.clear();
    this.update();
  }

  private applyTheme(theme: ThemePreference, animate: boolean): void {
    const resolved: ResolvedTheme = theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
    const root = document.documentElement;
    // The palette morphs on the live page (styles.css transitions --dark), so the glass keeps blurring
    // real content. A snapshot cross-fade would show unblurred stills for the length of the switch.
    if (animate && root.dataset.theme !== resolved && !reducedMotion()) {
      root.classList.add('theme-morph');
      window.clearTimeout(this.themeMorphTimer);
      this.themeMorphTimer = window.setTimeout(() => root.classList.remove('theme-morph'), 400);
    }
    root.dataset.theme = resolved;
    paintStatusBar(this.model.preferences.appearance, resolved);
  }

  /** Designs switch at once; only Snow Miku's scenery fades in, since it sits outside every glass ancestry. */
  private applyAppearance(appearance: AppearanceStyle): void {
    const root = document.documentElement;
    root.dataset.appearance = APPEARANCE_ATTRIBUTES[appearance];
    paintStatusBar(appearance, root.dataset.theme === 'dark' ? 'dark' : 'light');
    if (appearance === 'snowMiku') this.showScenery();
    else this.scenery?.hide();
  }

  /** Snow Miku's scenery is loaded the first time the design is shown; the service worker keeps it from then on. */
  private showScenery(): void {
    if (this.scenery) {
      this.scenery.show();
      return;
    }
    this.sceneryLoad ??= import('../designs/snowMiku/scenery.js').then(module => module.mountScenery(this.root)).then(scenery => {
      this.scenery = scenery;
      scenery.decorate(this.main);
      if (this.model.preferences.appearance === 'snowMiku') scenery.show();
    }, () => {
      // Offline before the design was ever fetched: its colours still apply, and the next showing retries.
      this.sceneryLoad = null;
    });
  }

  private history(direction: 'undo' | 'redo'): void {
    if (direction === 'undo') this.model.undo();
    else this.model.redo();
    this.syncText();
    this.update();
  }

  private syncText(): void {
    if (this.textarea.value !== this.model.draft) this.textarea.value = this.model.draft;
    this.model.commitDraft();
  }

  private scrollToBottom(): void {
    window.scrollTo({ top: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight), behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  private keyDown(event: KeyboardEvent): void {
    if (this.sections.dismissOnEscape(event)) return;
    if (this.sections.isOpen) {
      containTab(event, [this.navigation, this.toolbar]);
      return;
    }
    // Overlays keep navigation and the toolbar reachable, so Tab cycles through those plus the overlay.
    const overlay = this.settings.isOpen ? this.settings.root : this.full.isOpen ? this.full.dialog : null;
    if (overlay) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (overlay === this.settings.root) this.settings.setOpen(false);
        else this.full.close();
        return;
      }
      if (containTab(event, [this.navigation, this.toolbar, overlay])) return;
    }
    if (isStandalone(this.model.activeSection) || !(event.metaKey || event.ctrlKey)) return;
    if (event.target !== this.textarea && isEditableTarget(event.target)) return;
    const key = event.key.toLowerCase();
    if (key === 'z') {
      event.preventDefault();
      this.history(event.shiftKey ? 'redo' : 'undo');
    } else if (key === 'c' && !event.altKey && !event.shiftKey && document.activeElement !== this.textarea) {
      if (window.getSelection()?.toString()) return;
      event.preventDefault();
      void this.copyResult();
    }
  }

  private async copyResult(): Promise<void> {
    this.model.commitDraft();
    const result = computeResult(this.model, this.locale);
    if (!result.output || result.error) return;
    this.model.rememberStyle(result.output);
    try {
      await navigator.clipboard.writeText(result.output);
      this.toast.show(this.text.ui.resultCopied);
    } catch {
      this.toast.show(this.text.ui.clipboardWriteDenied, true);
    }
  }

  private replaceResult(): void {
    const result = computeResult(this.model, this.locale);
    if (!result.output || result.error) return;
    this.model.rememberStyle(result.output, true);
    this.model.replaceTarget(result.output, 'Replace Input');
    this.syncText();
    this.update();
    this.full.close();
  }

  private clearInput(): void {
    this.model.replaceDraft('', 'Clear Input');
    this.syncText();
    this.update();
    this.full.close();
  }

  private async readClipboard(): Promise<void> {
    try {
      const value = await navigator.clipboard.readText();
      this.model.replaceDraft(value, 'Read Clipboard');
      this.syncText();
      this.update();
      this.toast.show(this.text.ui.clipboardReplaced);
    } catch {
      this.toast.show(this.text.ui.clipboardReadDenied, true);
    }
  }
  private async importFile(file: File): Promise<void> {
    const ui = this.text.ui;
    const limitMiB = this.model.preferences.fileLimitMiB;
    if (file.size > limitMiB * 1048576) {
      this.toast.show(ui.fileTooLarge(file.name, limitMiB), true);
      return;
    }
    if (!confirm(ui.importFile(file.name, this.formatBytes(file.size)))) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let encoding = 'utf-8';
      let offset = 0;
      if (bytes[0] === 0xff && bytes[1] === 0xfe) { encoding = 'utf-16le'; offset = 2; }
      else if (bytes[0] === 0xfe && bytes[1] === 0xff) { encoding = 'utf-16be'; offset = 2; }
      else if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) offset = 3;
      // Fatal decoding rejects binary files instead of importing replacement characters.
      const value = new TextDecoder(encoding, { fatal: true }).decode(bytes.subarray(offset));
      this.model.replaceDraft(value, 'Import Text File');
      this.syncText();
      this.update();
      this.toast.show(ui.fileImported(file.name));
    } catch {
      this.toast.show(ui.invalidTextFile, true);
    }
  }

  private formatBytes(bytes: number): string {
    const ui = this.text.ui;
    if (bytes < 1024) return ui.bytes(new Intl.NumberFormat(this.locale).format(bytes));
    const decimal = new Intl.NumberFormat(this.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (bytes < 1048576) return ui.kibibytes(decimal.format(bytes / 1024));
    return ui.mebibytes(decimal.format(bytes / 1048576));
  }
}
