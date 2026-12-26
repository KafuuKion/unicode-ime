// Catalog views for the three sections. Each view builds its rows once and then updates them in
// place, so typing only touches the preview text that actually changed.
import { CODECS, isEmojiCarrier, type CodecId, type Direction } from '../core/codecs.js';
import { COMBINING_EFFECTS, type ZalgoPlacement } from '../core/combining.js';
import type { DakutenCategory } from '../core/dakuten.js';
import type { EscapeFormat, EscapeMode } from '../core/escapes.js';
import { supportsRegionalTerms, type HanRegion } from '../core/han.js';
import { INTERLEAVE_CHARACTERS, interleaveDisplay, type InterleavePosition } from '../core/interleave.js';
import { TRANSFORMATIONS, type TransformationGroupId, type TransformationId } from '../core/operations.js';
import type { RestoreSource } from '../core/restore.js';
import { BYTE_FORMATS, CHARSETS, type ByteFormat, type TextCharset } from '../core/textEncoding.js';
import { HOST_STYLE_ORDER, STYLE_GROUPS, type TextStyleId } from '../core/textStyles.js';
import type { messages } from '../localization.js';
import { AppModel } from '../state/model.js';
import { HAN_REGIONS } from '../state/preferences.js';
import { button, element, field, icon, input, option, paintSlider, reducedMotion, reflow, segmented, setIconLabel, slider, type Segmented } from './dom.js';
import { disclosure, expand, resizeCards } from './motion.js';
import { catalogName, PREVIEW_UNITS, StylePreviews } from './result.js';

type Text = ReturnType<typeof messages>;

export interface CatalogHost {
  readonly model: AppModel;
  readonly text: Text;
  save(): void;
  /** Re-renders everything that depends on the model: catalog rows, results, undo state. */
  update(): void;
  restoreHanResult(): void;
  convertHanResult(): void;
  /** Tapping the already selected item opens Full Result, matching the native host. */
  openResult(): void;
}

export interface SectionView {
  readonly root: HTMLElement;
  update(): void;
}

function group(heading: string): { readonly root: HTMLElement; readonly heading: HTMLHeadingElement; readonly list: HTMLUListElement } {
  const root = element('section', 'group');
  const title = element('h2', 'group-heading', heading);
  const list = element('ul', 'list');
  root.append(title, list);
  return { root, heading: title, list };
}

function check(): SVGSVGElement {
  const mark = icon('check');
  mark.classList.add('row-check');
  return mark;
}

/** Independent of favorites and the two pages' regular group ordering. */
class RestoreCard {
  readonly root = element('ul', 'list restore-card');
  private readonly item = element('li', 'row transformation-row');
  private readonly choose = button('', () => {
    if (this.host.model.restoring) { this.host.openResult(); return; }
    this.host.model.restoring = true;
    this.host.update();
  }, 'row-main');
  private readonly preview = element('span', 'row-preview');
  private readonly source = element('select');
  private readonly options: HTMLElement;

  constructor(private readonly host: CatalogHost) {
    const { ui, styles } = host.text;
    const label = element('span', 'row-text');
    label.append(element('span', 'row-caption', ui.restoreText), this.preview);
    this.choose.append(label, check());
    this.source.append(option('auto', ui.restoreAuto), option('marks', ui.restoreMarks));
    for (const id of HOST_STYLE_ORDER) this.source.append(option(id, styles[id]));
    this.source.addEventListener('change', () => {
      this.host.model.restoreSource = this.source.value as RestoreSource;
      this.host.update();
    });
    this.options = disclosure(field(ui.restoreSource, this.source, 'restore-options'));
    this.item.append(this.choose, this.options);
    this.root.append(this.item);
  }

  update(): void {
    const {model, text} = this.host;
    const target = model.target().text;
    const preview = target ? model.restored(target, PREVIEW_UNITS) : text.ui.noInput;
    if (this.preview.textContent !== preview) this.preview.textContent = preview;
    this.preview.classList.toggle('placeholder', !target);
    this.item.classList.toggle('selected', model.restoring);
    this.choose.setAttribute('aria-pressed', String(model.restoring));
    this.choose.setAttribute('aria-expanded', String(model.restoring));
    expand(this.options, model.restoring);
    if (this.source.value !== model.restoreSource) this.source.value = model.restoreSource;
  }
}

interface StyleRow {
  readonly item: HTMLLIElement;
  readonly choose: HTMLButtonElement;
  readonly detail: HTMLSpanElement;
  readonly star: HTMLButtonElement;
  favorite: boolean | null;
}

export class StylesView implements SectionView {
  readonly root = element('div', 'catalog-view styles-view');
  private readonly restore: RestoreCard;
  private readonly previews = new StylePreviews();
  private readonly rows = new Map<TextStyleId, StyleRow>();
  private readonly favorites: ReturnType<typeof group>;
  private readonly all: HTMLElement;
  private readonly allHeading: HTMLHeadingElement;
  /** One untitled card per style family, in host order. */
  private readonly families: readonly HTMLUListElement[];
  private selected: TextStyleId | null | undefined;
  private favoritesOrder: string | null = null;
  private departing: Animation | null = null;

  constructor(private readonly host: CatalogHost) {
    const ui = host.text.ui;
    this.restore = new RestoreCard(host);
    this.favorites = group(ui.favorites);
    this.all = element('section', 'group style-families');
    this.allHeading = element('h2', 'group-heading', ui.styles);
    this.families = STYLE_GROUPS.map(() => element('ul', 'list'));
    this.all.append(this.allHeading, ...this.families);
    this.root.append(this.restore.root, this.favorites.root, this.all);
    for (const id of HOST_STYLE_ORDER) this.rows.set(id, this.row(id));
  }

  update(): void {
    const { model, text } = this.host;
    this.restore.update();
    const target = model.target().text;
    const selected = model.restoring ? null : model.preferences.selectedStyle;
    const selectionChanged = selected !== this.selected;
    this.selected = selected;
    const previewsChanged = this.previews.setSource(target);
    const favorites = model.preferences.favoriteStyles;
    const order = favorites.join(' ');
    const favoritesChanged = order !== this.favoritesOrder;
    if (favoritesChanged) {
      if (this.favoritesOrder === null) this.regroup(favorites);
      else resizeCards([this.favorites.list, ...this.families], () => this.regroup(favorites));
      this.favoritesOrder = order;
    }
    if (!selectionChanged && !previewsChanged && !favoritesChanged) return;

    for (const [id, row] of this.rows) {
      if (selectionChanged) {
        const isSelected = id === selected;
        row.choose.setAttribute('aria-pressed', String(isSelected));
        row.item.classList.toggle('selected', isSelected);
      }
      if (previewsChanged) {
        const detail = target ? this.previews.get(id) : text.ui.noInput;
        if (row.detail.textContent !== detail) row.detail.textContent = detail;
        row.detail.classList.toggle('placeholder', !target);
      }
      if (favoritesChanged) {
        const favorite = favorites.includes(id);
        if (row.favorite !== favorite) {
          row.favorite = favorite;
          row.star.classList.toggle('on', favorite);
          const name = text.styles[id];
          setIconLabel(row.star, favorite ? text.ui.removeFavorite(name) : text.ui.addFavorite(name));
        }
      }
    }
  }
  private row(id: TextStyleId): StyleRow {
    const name = this.host.text.styles[id];
    const item = element('li', 'row style-row');
    const choose = button('', () => this.choose(id), 'row-main');
    const label = element('span', 'row-text');
    const detail = element('span', 'row-preview');
    label.append(element('span', 'row-caption', name), detail);
    choose.append(label, check());
    const star = button('', () => this.toggleFavorite(id), 'icon-button star');
    star.append(icon('star'));
    item.append(choose, star);
    return { item, choose, detail, star, favorite: null };
  }

  private choose(id: TextStyleId): void {
    const { model } = this.host;
    if (!model.restoring && model.preferences.selectedStyle === id) {
      this.host.openResult();
      return;
    }
    model.restoring = false;
    model.preferences.selectedStyle = id;
    this.host.save();
    this.host.update();
  }

  private toggleFavorite(id: TextStyleId): void {
    this.departing?.cancel();
    // Moving the final row also removes its group from the layout. Keep just
    // its appearance until the next card has slid into place.
    const list = this.rows.get(id)?.item.parentElement;
    if (list?.childElementCount === 1 && !reducedMotion()) {
      const bounds = list.getBoundingClientRect();
      const root = this.root.getBoundingClientRect();
      const copy = list.cloneNode(true) as HTMLElement;
      copy.inert = true;
      copy.setAttribute('aria-hidden', 'true');
      copy.style.position = 'absolute';
      copy.style.top = (bounds.top - root.top) + 'px';
      copy.style.width = bounds.width + 'px';
      this.root.append(copy);
      const flight = copy.animate([{height: bounds.height + 'px', opacity: 1}, {height: '0px', opacity: 0}],
        {duration: 220, easing: 'cubic-bezier(.2,.82,.2,1)'});
      this.departing = flight;
      flight.onfinish = flight.oncancel = () => {
        copy.remove();
        if (this.departing === flight) this.departing = null;
      };
    }
    const prefs = this.host.model.preferences;
    prefs.favoriteStyles = prefs.favoriteStyles.includes(id)
      ? prefs.favoriteStyles.filter(value => value !== id)
      : [...prefs.favoriteStyles, id];
    this.host.save();
    this.update();
  }

  /** Favorites lead in the order they were added and leave their family card; moved rows keep keyboard focus. */
  private regroup(orderedFavorites: readonly TextStyleId[]): void {
    const favorites = orderedFavorites.filter(id => this.rows.has(id));
    const focused = document.activeElement instanceof HTMLElement && this.root.contains(document.activeElement) ? document.activeElement : null;
    const marked = new Set(favorites);
    this.favorites.list.replaceChildren(...favorites.flatMap(id => this.rows.get(id)?.item ?? []));
    STYLE_GROUPS.forEach((family, index) => {
      const list = this.families[index];
      if (!list) return;
      list.replaceChildren(...family.filter(id => !marked.has(id)).flatMap(id => this.rows.get(id)?.item ?? []));
      list.hidden = list.childElementCount === 0;
    });
    this.favorites.root.hidden = favorites.length === 0;
    this.all.hidden = favorites.length === HOST_STYLE_ORDER.length;
    this.allHeading.classList.toggle('visually-hidden', favorites.length === 0);
    if (focused && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }
}
interface TransformationRow {
  readonly item: HTMLLIElement;
  readonly choose: HTMLButtonElement;
}

export class TransformationsView implements SectionView {
  readonly root = element('div', 'catalog-view transformations-view');
  private readonly restore: RestoreCard;
  private readonly rows = new Map<TransformationId, TransformationRow>();
  private options: { readonly id: TransformationId | 'restore'; readonly node: HTMLElement | null } | null = null;
  private hanAction: HTMLButtonElement | null = null;
  private hanPanel: HTMLElement | null = null;

  constructor(private readonly host: CatalogHost) {
    const { text } = host;
    this.restore = new RestoreCard(host);
    this.root.append(this.restore.root);
    const groups = new Map<TransformationGroupId, ReturnType<typeof group>>();
    for (const descriptor of TRANSFORMATIONS) {
      let section = groups.get(descriptor.group);
      if (!section) {
        section = group(text.transformationGroups[descriptor.group]);
        groups.set(descriptor.group, section);
        this.root.append(section.root);
      }
      const entry = text.transformations[descriptor.id];
      const item = element('li', 'row transformation-row');
      const choose = button('', () => this.choose(descriptor.id), 'row-main');
      const label = element('span', 'row-text');
      label.append(element('span', 'row-title', entry.title), element('span', 'row-detail', entry.detail));
      choose.append(label, check());
      item.append(choose);
      section.list.append(item);
      this.rows.set(descriptor.id, { item, choose });
    }
  }

  update(): void {
    this.restore.update();
    const selected = this.host.model.restoring ? 'restore' : this.host.model.selectedTransformation;
    if (this.options?.id !== selected) {
      for (const [id, row] of this.rows) {
        row.choose.setAttribute('aria-pressed', String(id === selected));
        row.item.classList.toggle('selected', id === selected);
      }
      this.showOptions(selected, this.options !== null && !reducedMotion());
    }
    if (selected === 'hanConvert' && this.hanAction) {
      const status = this.host.model.hanDictionaryStatus;
      const hidden = status !== 'unloaded' && status !== 'failed';
      const label = status === 'failed' ? this.host.text.ui.hanDictionaryRetry : this.host.text.ui.hanConvertAction;
      if (this.hanPanel) expand(this.hanPanel, !hidden);
      if (this.hanAction.textContent !== label) this.hanAction.textContent = label;
    }
  }
  private choose(id: TransformationId): void {
    const { model } = this.host;
    if (!model.restoring && model.selectedTransformation === id) {
      if (id === 'hanConvert' && model.hanDictionaryStatus) return;
      this.host.openResult();
      return;
    }
    model.restoring = false;
    model.selectedTransformation = id;
    if (id === 'hanConvert') this.host.restoreHanResult();
    else this.host.update();
  }

  /** Options disclose under the selected row; the previous panel collapses while the new one opens. */
  private showOptions(id: TransformationId | 'restore', animate: boolean): void {
    const previous = this.options?.node ?? null;
    this.hanAction = null;
    this.hanPanel = null;
    const body = id === 'restore' ? null : this.buildOptions(id);
    let node: HTMLElement | null = null;
    if (body && id !== 'restore') {
      const controls = element('fieldset', 'controls');
      controls.append(element('legend', 'controls-title', this.host.text.ui.options), body);
      node = disclosure(controls);
      this.rows.get(id)?.item.append(node);
    }
    this.options = { id, node };
    if (previous) {
      expand(previous, false);
      // If navigation detaches the catalog mid-transition, the animations cancel.
      const running = animate ? previous.getAnimations() : [];
      if (running.length) void Promise.allSettled(running.map(a => a.finished)).then(() => previous.remove());
      else previous.remove();
    }
    if (node) {
      if (animate) reflow(node);
      expand(node, true);
    }
  }
  private buildOptions(id: TransformationId): HTMLElement | null {
    const host = this.host;
    const { model, text } = host;
    const prefs = model.preferences;
    const ui = text.ui;
    const body = element('div', 'controls-body');
    const changed = (): void => { host.save(); host.update(); };
    if (id === 'dakuten' || id === 'handakuten') {
      const categories: readonly DakutenCategory[] = ['lettersKanaHanNumbers', 'punctuationAndSymbols', 'emoji', 'whitespace'];
      for (const category of categories) {
        const box = input('checkbox', 'checkbox');
        box.checked = prefs.dakutenCategories.includes(category);
        box.addEventListener('change', () => {
          const set = new Set(prefs.dakutenCategories);
          if (box.checked) set.add(category); else set.delete(category);
          prefs.dakutenCategories = [...set];
          changed();
        });
        body.append(field(ui.dakutenCategories[category], box, 'check-field'));
      }
    } else if (id === 'hanConvert') {
      const from = element('select');
      const to = element('select');
      for (const region of HAN_REGIONS) {
        from.append(option(region, ui.hanRegions[region]));
        to.append(option(region, ui.hanRegions[region]));
      }
      from.value = prefs.hanFrom;
      to.value = prefs.hanTo;
      const regionalTerms = input('checkbox', 'checkbox');
      this.hanAction = button('', () => host.convertHanResult(), 'pill-button');
      this.hanPanel = disclosure(this.hanAction);
      const changedHan = (): void => { host.save(); host.restoreHanResult(); };
      const syncRegionalTerms = (): void => {
        regionalTerms.disabled = !supportsRegionalTerms(prefs.hanFrom, prefs.hanTo);
        regionalTerms.checked = !regionalTerms.disabled && prefs.hanRegionalTerms;
      };
      const changeRegions = (): void => {
        prefs.hanFrom = from.value as HanRegion;
        prefs.hanTo = to.value as HanRegion;
        syncRegionalTerms();
        prefs.hanRegionalTerms = regionalTerms.checked;
        changedHan();
      };
      syncRegionalTerms();
      from.addEventListener('change', changeRegions);
      to.addEventListener('change', changeRegions);
      regionalTerms.addEventListener('change', () => {
        prefs.hanRegionalTerms = regionalTerms.checked;
        changedHan();
      });
      body.append(
        field(ui.hanFrom, from, 'han-region-field'),
        field(ui.hanTo, to, 'han-region-field'),
        field(ui.hanRegionalTerms, regionalTerms, 'check-field'),
        this.hanPanel,
      );
    } else if (id === 'interleave') {
      const character = element('select');
      for (const item of INTERLEAVE_CHARACTERS) character.append(option(item.id, `${interleaveDisplay(item)} ${catalogName(text.interleaveCharacters, item.id)}`));
      character.value = prefs.interleaveCharacter;
      const position = element('select');
      const positions: readonly InterleavePosition[] = ['betweenAll', 'replaceWhitespace', 'wordBoundaries', 'replaceHyphenMinus', 'removeExisting'];
      for (const value of positions) position.append(option(value, ui.interleavePositions[value]));
      position.value = prefs.interleavePosition;
      const custom = input('text', 'text-field');
      custom.value = prefs.interleaveCustom;
      custom.spellcheck = false;
      const customField = disclosure(field(ui.customCharacters, custom));
      const syncCustom = (): void => { expand(customField, INTERLEAVE_CHARACTERS.find(item => item.id === character.value)?.value === null); };
      syncCustom();
      character.addEventListener('change', () => { prefs.interleaveCharacter = character.value; syncCustom(); changed(); });
      position.addEventListener('change', () => { prefs.interleavePosition = position.value as InterleavePosition; changed(); });
      custom.addEventListener('input', () => { prefs.interleaveCustom = custom.value; changed(); });
      body.append(field(ui.character, character), field(ui.position, position), customField);
    } else if (id === 'zalgo') {
      const count = slider(0, 15);
      count.value = String(prefs.zalgoCount);
      paintSlider(count);
      const caption = element('span', 'field-label', ui.marksPerSide(prefs.zalgoCount));
      count.addEventListener('input', () => {
        prefs.zalgoCount = Number(count.value);
        caption.textContent = ui.marksPerSide(prefs.zalgoCount);
        changed();
      });
      const placement = element('select');
      const placements: readonly ZalgoPlacement[] = ['postfix', 'prefix', 'both'];
      for (const value of placements) placement.append(option(value, ui.zalgoPlacements[value]));
      placement.value = prefs.zalgoPlacement;
      placement.addEventListener('change', () => { prefs.zalgoPlacement = placement.value as ZalgoPlacement; changed(); });
      const skip = input('checkbox', 'checkbox');
      skip.checked = prefs.zalgoSkipWhitespace;
      skip.addEventListener('change', () => { prefs.zalgoSkipWhitespace = skip.checked; changed(); });
      const regenerate = button('', () => { model.zalgoSeed = AppModel.randomSeed(); host.update(); }, 'pill-button');
      regenerate.append(icon('refresh'), element('span', '', ui.regenerate));
      body.append(field(caption, count, 'slider-field'), field(ui.placement, placement), field(ui.skipWhitespace, skip, 'check-field'), regenerate);
    } else if (id === 'fixedOverlay') {
      const overlay = element('select');
      for (const effect of COMBINING_EFFECTS) overlay.append(option(effect.id, `◌${effect.marks} ${catalogName(text.effects, effect.id)}`));
      overlay.value = prefs.selectedOverlay;
      overlay.addEventListener('change', () => { prefs.selectedOverlay = overlay.value; changed(); });
      body.append(field(ui.overlay, overlay));
    }
    return body.childElementCount > 0 ? body : null;
  }
}

function byteFields(host: CatalogHost, changed: () => void): { text: HTMLElement; convert: HTMLElement } {
  const { preferences: prefs } = host.model;
  const { ui } = host.text;
  const charset = (key: 'charset'|'sourceCharset'|'targetCharset'): HTMLSelectElement => {
    const select = element('select');
    for (const name of CHARSETS) select.append(option(name, name));
    select.value = prefs[key];
    select.addEventListener('change', () => { prefs[key] = select.value as TextCharset; changed(); });
    return select;
  };
  const format = (key: 'byteFormat'|'sourceFormat'|'targetFormat'): HTMLSelectElement => {
    const select = element('select');
    for (const value of BYTE_FORMATS) select.append(option(value, ui.byteFormats[value]));
    select.value = prefs[key];
    select.addEventListener('change', () => { prefs[key] = select.value as ByteFormat; changed(); });
    return select;
  };
  const text = element('div', 'byte-settings');
  text.append(field(ui.charset, charset('charset')), field(ui.byteFormat, format('byteFormat')));

  const convert = element('div', 'byte-settings');
  const sourceFormat = format('sourceFormat');
  const targetFormat = format('targetFormat');
  const sourceCharset = charset('sourceCharset');
  const targetCharset = charset('targetCharset');
  const swap = button('', () => {
    [prefs.sourceFormat, prefs.targetFormat] = [prefs.targetFormat, prefs.sourceFormat];
    sourceFormat.value = prefs.sourceFormat;
    targetFormat.value = prefs.targetFormat;
    if (prefs.transcode) {
      [prefs.sourceCharset, prefs.targetCharset] = [prefs.targetCharset, prefs.sourceCharset];
      sourceCharset.value = prefs.sourceCharset;
      targetCharset.value = prefs.targetCharset;
    }
    changed();
  }, 'icon-button swap-bytes');
  swap.append(icon('swap'));
  setIconLabel(swap, ui.swapBytes);
  const formats = element('div', 'byte-pair');
  formats.append(field(ui.sourceFormat, sourceFormat), swap, field(ui.targetFormat, targetFormat));
  const encodings = element('div', 'byte-pair');
  encodings.append(field(ui.sourceCharset, sourceCharset), field(ui.targetCharset, targetCharset));
  const charsetPanel = disclosure(encodings);
  const transcode = input('checkbox', 'checkbox');
  transcode.checked = prefs.transcode;
  expand(charsetPanel, prefs.transcode);
  transcode.addEventListener('change', () => {
    prefs.transcode = transcode.checked;
    expand(charsetPanel, prefs.transcode);
    changed();
  });
  convert.append(formats, field(ui.transcode, transcode, 'check-field'), charsetPanel);
  return { text, convert };
}

export class CodecsView implements SectionView {
  readonly root = element('div', 'catalog-view codecs-view');
  private readonly controls = new Map<CodecId, Segmented<Direction>>();
  private readonly options: { row: HTMLElement; codec: CodecId; direction?: Direction | 'text' }[] = [];
  private selected: CodecId | null = null;
  private direction: Direction | null = null;

  constructor(private readonly host: CatalogHost) {
    const { model, text } = host;
    const ui = text.ui;
    const prefs = model.preferences;
    const changed = (): void => { host.save(); host.update(); };

    for (const codec of CODECS) {
      const section = group(text.codecs[codec]);
      section.root.dataset.codec = codec;
      const choices: Direction[] = codec === 'text' ? ['encode', 'decode', 'convert'] : ['encode', 'decode'];
      const control = segmented(choices, direction => {
        if (model.selectedCodec === codec && model.codecDirection === direction) {
          host.openResult();
          return;
        }
        model.selectedCodec = codec;
        model.codecDirection = direction;
        host.update();
      });
      control.setLabels(ui);
      control.root.setAttribute('aria-label', text.codecs[codec]);
      this.controls.set(codec, control);
      const segmentRow = element('li', 'row segment-row');
      segmentRow.append(control.root);
      section.list.append(segmentRow);
      this.root.append(section.root);

      const addOption = (content: HTMLElement, direction?: Direction | 'text'): void => {
        const fieldRow = element('div', 'field-row');
        fieldRow.append(content);
        const row = disclosure(fieldRow, 'li');
        section.list.append(row);
        this.options.push({ row, codec, ...(direction && { direction }) });
      };
      if (codec === 'unicode') {
        const format = element('select');
        const formats: readonly (readonly [EscapeFormat, string])[] = [
          ['utf16', 'UTF-16'], ['swift', 'Swift'], ['uPlus', 'U+'], ['htmlHex', 'HTML Hexadecimal'], ['htmlDecimal', 'HTML Decimal'],
        ];
        for (const [value, label] of formats) format.append(option(value, label));
        format.value = prefs.escapeFormat;
        format.addEventListener('change', () => { prefs.escapeFormat = format.value as EscapeFormat; changed(); });
        const mode = element('select');
        for (const value of ['common', 'broad'] as const) mode.append(option(value, ui[value]));
        mode.value = prefs.escapeMode;
        mode.addEventListener('change', () => { prefs.escapeMode = mode.value as EscapeMode; changed(); });
        addOption(field(ui.outputFormat, format), 'encode');
        addOption(field(ui.decodeMode, mode), 'decode');
      } else if (codec === 'text') {
        const fields = byteFields(host, changed);
        addOption(fields.text, 'text');
        addOption(fields.convert, 'convert');
      } else if (codec === 'json') {
        const quoted = input('checkbox', 'checkbox');
        quoted.checked = prefs.jsonQuoted;
        quoted.addEventListener('change', () => { prefs.jsonQuoted = quoted.checked; changed(); });
        addOption(field(ui.jsonQuoted, quoted, 'check-field'), 'encode');
        addOption(element('p', 'row-detail codec-hint', ui.jsonHint), 'decode');
      } else if (codec === 'base64') {
        const urlSafe = input('checkbox', 'checkbox');
        urlSafe.checked = prefs.base64URLSafe;
        urlSafe.addEventListener('change', () => { prefs.base64URLSafe = urlSafe.checked; changed(); });
        addOption(field(ui.base64URLSafe, urlSafe, 'check-field'), 'encode');
      } else if (codec === 'emoji') {
        const carrier = input('text', 'text-field');
        carrier.value = model.emojiCarrier;
        carrier.spellcheck = false;
        carrier.autocomplete = 'off';
        carrier.addEventListener('focus', () => carrier.select());
        carrier.addEventListener('input', () => {
          model.emojiCarrier = carrier.value;
          const valid = isEmojiCarrier(carrier.value);
          carrier.setAttribute('aria-invalid', String(!valid));
          if (valid) {
            prefs.emojiCarrier = carrier.value;
            host.save();
          }
          host.update();
        });
        addOption(field(ui.emojiCarrier, carrier, 'carrier-field'), 'encode');
        const format = element('select');
        format.append(option('butler', 'Paul Butler'), option('badApple', 'Bad Apple'));
        format.value = prefs.badApple ? 'badApple' : 'butler';
        format.addEventListener('change', () => { prefs.badApple = format.value === 'badApple'; changed(); });
        addOption(field(ui.emojiFormat, format));
        addOption(element('p', 'row-detail codec-hint', ui.emojiHint));
      } else {
        addOption(element('p', 'row-detail codec-hint', text.codecHints[codec]));
      }
    }
  }

  update(): void {
    const { selectedCodec, codecDirection } = this.host.model;
    if (selectedCodec === this.selected && codecDirection === this.direction) return;
    for (const [codec, control] of this.controls) {
      control.select(codec === selectedCodec ? codecDirection : null, this.selected === selectedCodec);
    }
    for (const { row, codec, direction } of this.options) {
      const visible = direction === 'text' ? codecDirection !== 'convert' : !direction || direction === codecDirection;
      expand(row, codec === selectedCodec && visible);
    }
    this.selected = selectedCodec;
    this.direction = codecDirection;
  }
}
