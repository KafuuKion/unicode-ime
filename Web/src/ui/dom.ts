// Small DOM helpers shared by the UI modules. No framework: every view owns its nodes.

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(text: string, action: () => void, className = ''): HTMLButtonElement {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function option(value: string, label: string): HTMLOptionElement {
  const node = element('option', '', label);
  node.value = value;
  return node;
}

export function input(type: string, className = ''): HTMLInputElement {
  const node = element('input', className);
  node.type = type;
  return node;
}

export function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isCompact(): boolean {
  return matchMedia('(max-width: 759px)').matches;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);
}

export function isTextInputTarget(target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    const type = target.type.toLowerCase();
    return !type || ['text', 'search', 'url', 'tel', 'email', 'password', 'number'].includes(type);
  }
  return target.isContentEditable;
}

// 24×24 stroke glyphs drawn to sit with SF Symbols: round caps, 1.75 stroke, optical centering.
const ICON_PATHS = {
  compose: ['M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7', 'm9 12 9-9a2.12 2.12 0 0 1 3 3l-9 9-4 1 1-4Zm7-7 3 3'],
  search: ['M17 10.5a6.75 6.75 0 1 1-13.5 0 6.75 6.75 0 1 1 13.5 0ZM15.5 15.5l5 5'],
  grid: ['M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z'],
  style: ['M3 18.5 8 5.5h1.3l5 13M4.9 14h7.4', 'M21 11.6v6.9M21 13.6a3 3 0 1 0 0 3'],
  transform: ['M4.5 19.5 15 9', 'm13.4 7.4 3.2 3.2', 'M18.5 2.75v3.5M16.75 4.5h3.5', 'M20 11.75v2.5M18.75 13h2.5', 'M9.25 3.25v2.5M8 4.5h2.5'],
  terminal: ['M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z', 'm7 9 3 3-3 3m6 0h4'],
  swap: ['M4 8h16m-4-4 4 4-4 4', 'M20 16H4m4-4-4 4 4 4'],
  code: ['m8.5 7-5 5 5 5M15.5 7l5 5-5 5', 'm13.5 4.5-3 15'],
  typesetting: ['M3 5h11M8.5 5v14M5.5 19h6M15 11h6M15 15h6M15 19h6'],
  yen: ['M7 4l5 7 5-7M12 11v9M6 12h12M6 16h12'],
  art: ['M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z', 'm6 15.5 3.5-5 3 4 2-2.5 3.5 3.5M15.75 8.5h.01'],
  more: ['M5 12h.01m6.99 0h.01m6.99 0h.01'],
  // Six-tooth gear generated on a 60° grid so every tooth and fillet is identical.
  settings: ['M12 9.25a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 1 1 0-5.5Z', 'M10.03 4.05Q10.08 2.95 11.18 2.95L12.82 2.95Q13.92 2.95 13.97 4.05L13.98 4.4Q14.02 5.4 14.66 5.68L15.45 6.02L16.14 6.54Q16.71 6.95 17.59 6.49L17.9 6.32Q18.87 5.81 19.42 6.76L20.25 8.19Q20.8 9.14 19.87 9.73L19.57 9.91Q18.72 10.45 18.8 11.15L18.9 12L18.8 12.85Q18.72 13.55 19.57 14.09L19.87 14.27Q20.8 14.86 20.25 15.81L19.42 17.24Q18.87 18.19 17.9 17.68L17.59 17.51Q16.71 17.05 16.14 17.46L15.45 17.98L14.66 18.32Q14.02 18.6 13.98 19.6L13.97 19.95Q13.92 21.05 12.82 21.05L11.18 21.05Q10.08 21.05 10.03 19.95L10.02 19.6Q9.98 18.6 9.34 18.32L8.55 17.98L7.86 17.46Q7.29 17.05 6.41 17.51L6.1 17.68Q5.13 18.19 4.58 17.24L3.75 15.81Q3.2 14.86 4.13 14.27L4.43 14.09Q5.28 13.55 5.2 12.85L5.1 12L5.2 11.15Q5.28 10.45 4.43 9.91L4.13 9.73Q3.2 9.14 3.75 8.19L4.58 6.76Q5.13 5.81 6.1 6.32L6.41 6.49Q7.29 6.95 7.86 6.54L8.55 6.02L9.34 5.68Q9.98 5.4 10.02 4.4Z'],
  undo: ['M8.5 13.5 4 9l4.5-4.5', 'M4.5 9h10a5 5 0 0 1 0 10H11'],
  redo: ['m15.5 13.5 4.5-4.5-4.5-4.5', 'M19.5 9h-10a5 5 0 0 0 0 10H13'],
  bottom: ['M12 4v11.5m-5-5 5 5 5-5', 'M5 20h14'],
  clipboard: ['M9 4.5H7.5A1.5 1.5 0 0 0 6 6v13.5A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H15', 'M9.5 3h5a.5.5 0 0 1 .5.5v1.5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5V3.5a.5.5 0 0 1 .5-.5Z', 'M12 9.5v7m-3-3 3 3 3-3'],
  copy: ['M9.5 8h9A1.5 1.5 0 0 1 20 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8 18.5v-9A1.5 1.5 0 0 1 9.5 8Z', 'M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8'],
  replace: ['M4 12h10.5M10.5 7.5 15 12l-4.5 4.5', 'M19.5 5v14'],
  clear: ['M4.5 7h15M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2', 'M6.5 7l.8 12.1A1 1 0 0 0 8.3 20h7.4a1 1 0 0 0 1-.9L17.5 7', 'M10.25 11v5.25m3.5-5.25v5.25'],
  expand: ['M14 4h6v6M20 4l-6.5 6.5', 'M10 20H4v-6m0 6 6.5-6.5'],
  close: ['m6.5 6.5 11 11m0-11-11 11'],
  refresh: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3', 'M19.5 4.5v4h-4'],
  check: ['m5 12.5 4.5 4.5L19 7.5'],
  alert: ['M10.7 4.25a1.5 1.5 0 0 1 2.6 0l7.6 13.5a1.5 1.5 0 0 1-1.3 2.25H4.4a1.5 1.5 0 0 1-1.3-2.25Z', 'M12 9.5v4', 'M12 16.75v.01'],
  star: ['M12 3.6l2.53 5.13 5.67.83-4.1 4 .97 5.64L12 16.54 6.93 19.2l.97-5.64-4.1-4 5.67-.83Z'],
  spark: ['M12 3.5c.5 3.9 2.6 6 6.5 6.5-3.9.5-6 2.6-6.5 6.5-.5-3.9-2.6-6-6.5-6.5 3.9-.5 6-2.6 6.5-6.5Z', 'M18.5 15.5c.2 1.5 1 2.3 2.5 2.5-1.5.2-2.3 1-2.5 2.5-.2-1.5-1-2.3-2.5-2.5 1.5-.2 2.3-1 2.5-2.5Z'],
} as const;
export type IconName = keyof typeof ICON_PATHS;

export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('icon', `icon-${name}`);
  for (const value of ICON_PATHS[name]) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', value);
    svg.append(path);
  }
  return svg;
}

/** Icon-only controls keep a localized accessible name and a matching tooltip. */
export function setIconLabel(node: HTMLElement, label: string): void {
  node.setAttribute('aria-label', label);
  node.title = label;
}

export function iconButton(name: IconName, action: () => void, className = ''): HTMLButtonElement {
  const node = button('', action, ['icon-button', className].filter(Boolean).join(' '));
  node.append(icon(name));
  return node;
}

/** Icon button whose text label can be revealed by layout; the label stays the accessible name. */
export function actionButton(name: IconName, action: () => void, className = ''): { readonly button: HTMLButtonElement; readonly label: HTMLSpanElement } {
  const node = button('', action, ['action-button', className].filter(Boolean).join(' '));
  const label = element('span', 'action-label');
  node.append(icon(name), label);
  return { button: node, label };
}

export function setActionLabel(entry: { readonly button: HTMLButtonElement; readonly label: HTMLSpanElement }, text: string): void {
  entry.label.textContent = text;
  setIconLabel(entry.button, text);
}

/**
 * Moves the selection bubble of an equal-width control to `index`. CSS derives the geometry from
 * `--i`/`--n`, so nothing is measured. The leading edge travels faster than the trailing one, so the
 * bubble stretches toward its destination and settles instead of sliding as a rigid block.
 */
export function moveIndicator(container: HTMLElement, index: number, animate: boolean): void {
  const current = container.style.getPropertyValue('--i');
  if (current === String(index)) return;
  const previous = Number(current);
  const moving = animate && current !== '' && !reducedMotion();
  if (moving) {
    const forward = index > previous;
    container.style.setProperty('--start-duration', forward ? '460ms' : '300ms');
    container.style.setProperty('--end-duration', forward ? '300ms' : '460ms');
  } else {
    container.classList.add('no-motion');
  }
  container.style.setProperty('--i', String(index));
  if (!moving) {
    reflow(container);
    container.classList.remove('no-motion');
  }
}

/** Range input styled as a capsule; `--ratio` drives the filled part of the track. */
export function slider(min: number, max: number): HTMLInputElement {
  const node = input('range', 'slider');
  node.min = String(min);
  node.max = String(max);
  node.step = '1';
  node.addEventListener('input', () => paintSlider(node));
  return node;
}

/** The minimum leaves the track empty and the maximum fills it to both caps; `data-edge` marks the two ends. */
export function paintSlider(node: HTMLInputElement): void {
  const min = Number(node.min);
  const max = Number(node.max);
  const ratio = Math.min(1, Math.max(0, max > min ? (Number(node.value) - min) / (max - min) : 0));
  node.style.setProperty('--ratio', String(ratio));
  if (ratio === 0) node.dataset.edge = 'min';
  else if (ratio === 1) node.dataset.edge = 'max';
  else delete node.dataset.edge;
}

/** Forces a style flush so a following class change transitions from the current state. */
export function reflow(node: HTMLElement): void {
  void node.offsetWidth;
}

/** The two popovers and their shared scrim can reverse direction before dismissal ends. */
export function layerVisibility(node: HTMLElement): (visible: boolean) => void {
  let timer = 0;
  node.hidden = true;
  return visible => {
    if (node.classList.contains('visible') === visible) return;
    window.clearTimeout(timer);
    if (visible) {
      node.hidden = false;
      reflow(node);
      node.classList.add('visible');
    } else {
      node.classList.remove('visible');
      timer = window.setTimeout(() => { node.hidden = true; }, reducedMotion() ? 0 : 320);
    }
  };
}

const FOCUSABLE = 'button, input, select, textarea, [href], [tabindex], [contenteditable="true"]';

/** Visible, enabled, tabbable controls inside the given scopes, in document order. */
export function tabbable(scopes: readonly Element[]): HTMLElement[] {
  const nodes = new Set<HTMLElement>();
  for (const scope of scopes) {
    for (const node of scope.querySelectorAll<HTMLElement>(FOCUSABLE)) {
      if (node.tabIndex < 0 || node.matches(':disabled') || node.closest('[hidden], [inert]')) continue;
      if (node.getClientRects().length === 0) continue;
      nodes.add(node);
    }
  }
  return [...nodes].sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
}

/** Keeps Tab focus cycling within the given scopes. Returns true when the event was handled. */
export function containTab(event: KeyboardEvent, scopes: readonly Element[]): boolean {
  if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return false;
  const controls = tabbable(scopes);
  if (!controls.length) return false;
  const current = controls.indexOf(document.activeElement as HTMLElement);
  const step = event.shiftKey ? -1 : 1;
  const next = current < 0 ? (event.shiftKey ? controls.length - 1 : 0) : (current + step + controls.length) % controls.length;
  event.preventDefault();
  controls[next]?.focus({ preventScroll: true });
  return true;
}

/** A settings-style row: caption on the leading side, control on the trailing side (or below). */
export function field(caption: string | HTMLElement, control: HTMLElement, className = ''): HTMLLabelElement {
  const node = element('label', ['field', className].filter(Boolean).join(' '));
  node.append(typeof caption === 'string' ? element('span', 'field-label', caption) : caption, control);
  return node;
}

export interface Segmented<T extends string> {
  readonly root: HTMLDivElement;
  select(value: T | null, animate: boolean): void;
  setLabels(labels: Readonly<Record<T, string>>): void;
}

/** Equal-width segmented control with a sliding glass bubble; segments expose `aria-pressed`. */
export function segmented<T extends string>(values: readonly T[], onSelect: (value: T) => void): Segmented<T> {
  const root = element('div', 'segmented');
  root.setAttribute('role', 'group');
  root.style.setProperty('--n', String(values.length));
  const indicator = element('span', 'indicator');
  root.append(indicator);
  const segments = values.map(value => {
    const node = button('', () => onSelect(value), 'segment');
    node.dataset.value = value;
    root.append(node);
    return node;
  });
  return {
    root,
    select(value, animate) {
      values.forEach((item, index) => segments[index]?.setAttribute('aria-pressed', String(item === value)));
      indicator.hidden = value === null;
      if (value !== null) moveIndicator(root, values.indexOf(value), animate);
    },
    setLabels(labels) {
      values.forEach((item, index) => { const node = segments[index]; if (node) node.textContent = labels[item]; });
    },
  };
}
