import { standaloneSections } from './standalone.js';
import type { messages } from '../localization.js';
import type { SectionId } from '../state/model.js';
import { button, element, icon, layerVisibility, moveIndicator, type IconName } from './dom.js';

const PRIMARY_SECTIONS = ['styles', 'transformations', 'escapes'] as const;
const MORE_SECTIONS = standaloneSections;
const ALL_SECTIONS = [...PRIMARY_SECTIONS, ...MORE_SECTIONS] as const;
const SECTION_ICONS: Record<Exclude<SectionId, 'kaomoji' | 'choyen'>, IconName> = {
  styles: 'style', transformations: 'transform', escapes: 'code', typesetting: 'typesetting', art: 'art',
};

interface NavEntry {
  readonly section: SectionId;
  readonly control: HTMLButtonElement;
  readonly full: HTMLSpanElement;
  readonly short: HTMLSpanElement;
}

function sectionIcon(section: SectionId): SVGSVGElement | HTMLSpanElement {
  if (section !== 'kaomoji' && section !== 'choyen') return icon(SECTION_ICONS[section]);
  const mark = element('span', section === 'kaomoji' ? 'icon icon-kaomoji' : 'icon icon-yen');
  if (section === 'kaomoji') mark.append(element('span', '', '|'), 'ω･)');
  else mark.textContent = '¥';
  mark.setAttribute('aria-hidden', 'true');
  return mark;
}

export class SectionNavigation {
  readonly root = element('nav', 'sections');
  readonly popup = element('div', 'sections more-popup');
  private readonly showPopup = layerVisibility(this.popup);
  private readonly extraIndicator = element('span', 'indicator');
  private readonly compact = matchMedia('(max-width: 759px)');
  private readonly more = button('', () => this.setOpen(!this.isOpen), 'nav-item more-trigger');
  private readonly moreLabel = element('span', 'nav-label');
  private readonly entries: NavEntry[] = [];
  private readonly extraEntries = new Map<SectionId, HTMLButtonElement>();
  private section: SectionId = 'styles';
  private ui: ReturnType<typeof messages>['ui'] | null = null;

  constructor(select: (section: SectionId) => void, private readonly changed: (open: boolean) => void) {
    this.root.append(element('span', 'indicator'));
    for (const section of ALL_SECTIONS) {
      const full = element('span', 'nav-label full');
      const short = element('span', 'nav-label short');
      const control = button('', () => select(section), 'nav-item');
      control.dataset.section = section;
      control.append(sectionIcon(section), full, short);
      this.root.append(control);
      this.entries.push({ section, control, full, short });
    }
    this.more.append(icon('more'), this.moreLabel);
    this.more.setAttribute('aria-controls', 'more-sections');
    this.more.setAttribute('aria-expanded', 'false');
    this.root.append(this.more);
    this.popup.id = 'more-sections';
    this.popup.inert = true;
    this.popup.setAttribute('role', 'group');
    this.popup.style.setProperty('--n', String(MORE_SECTIONS.length));
    this.popup.append(this.extraIndicator);
    for (const section of MORE_SECTIONS) {
      const control = button('', () => {
        this.close(true);
        select(section);
      }, 'nav-item');
      control.dataset.section = section;
      control.append(sectionIcon(section), element('span', 'nav-label'));
      this.popup.append(control);
      this.extraEntries.set(section, control);
    }
    this.compact.addEventListener('change', () => this.layout());
    this.layout();
  }

  get isOpen(): boolean { return this.popup.classList.contains('visible'); }

  localize(ui: ReturnType<typeof messages>['ui']): void {
    this.ui = ui;
    this.root.setAttribute('aria-label', ui.applicationSections);
    this.moreLabel.textContent = ui.more;
    this.popup.setAttribute('aria-label', ui.more);
    for (const { section, control, full, short } of this.entries) {
      full.textContent = ui.sections[section];
      short.textContent = ui.mobileSections[section];
      control.setAttribute('aria-label', ui.sections[section]);
    }
    for (const [section, control] of this.extraEntries) {
      control.querySelector('.nav-label')!.textContent = ui.mobileSections[section];
      control.setAttribute('aria-label', ui.sections[section]);
    }
    this.labelMore();
  }

  setCurrent(section: SectionId, animate: boolean): void {
    this.section = section;
    for (const entry of this.entries) this.markCurrent(entry.control, entry.section === section);
    for (const [item, control] of this.extraEntries) this.markCurrent(control, item === section);
    const collapsedCurrent = this.extraEntries.has(section);
    this.extraIndicator.hidden = !collapsedCurrent;
    if (collapsedCurrent) moveIndicator(this.popup, ALL_SECTIONS.indexOf(section) - PRIMARY_SECTIONS.length, false);
    this.more.classList.toggle('current', collapsedCurrent);
    this.labelMore();
    moveIndicator(this.root, this.compact.matches && collapsedCurrent ? PRIMARY_SECTIONS.length : ALL_SECTIONS.indexOf(section), animate);
  }

  close(restoreFocus = false): void {
    if (!this.isOpen) return;
    this.setOpen(false);
    if (restoreFocus) this.more.focus({ preventScroll: true });
  }

  dismissOnEscape(event: KeyboardEvent): boolean {
    if (event.key !== 'Escape' || !this.isOpen) return false;
    event.preventDefault();
    this.close(true);
    return true;
  }

  focusSection(section: SectionId): void {
    const control = this.entries.find(entry => entry.section === section)?.control;
    (control?.hidden ? this.more : control)?.focus({ preventScroll: true });
  }

  private setOpen(open: boolean): void {
    this.popup.inert = !open;
    this.showPopup(open);
    this.more.setAttribute('aria-expanded', String(open));
    this.changed(open);
  }

  private layout(): void {
    const compact = this.compact.matches;
    const active = document.activeElement;
    const focusCurrent = !compact && (active === this.more || this.popup.contains(active))
      || compact && this.entries.some(({ control, section }) => control === active && this.extraEntries.has(section));
    this.close();
    this.more.hidden = !compact;
    for (const entry of this.entries) entry.control.hidden = compact && this.extraEntries.has(entry.section);
    this.root.style.setProperty('--n', String(compact ? PRIMARY_SECTIONS.length + 1 : ALL_SECTIONS.length));
    this.setCurrent(this.section, false);
    if (focusCurrent) this.focusSection(this.section);
  }

  private markCurrent(control: HTMLButtonElement, current: boolean): void {
    if (current) control.setAttribute('aria-current', 'page');
    else control.removeAttribute('aria-current');
  }

  private labelMore(): void {
    if (!this.ui) return;
    const { more, sections } = this.ui;
    const current = this.extraEntries.has(this.section);
    this.more.setAttribute('aria-label', current ? this.ui.withNote(more, sections[this.section]) : more);
  }
}
