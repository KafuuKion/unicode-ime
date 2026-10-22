// The results dock and Full Result. Both render the same surface; Full Result morphs out of the dock.
import type { messages } from '../localization.js';
import { actionButton, element, reducedMotion, reflow, setActionLabel, type IconName } from './dom.js';
import type { Result } from './result.js';

type Text = ReturnType<typeof messages>;
export type ResultAction = 'copy' | 'replace' | 'clear' | 'full' | 'close';

export interface ResultHandlers {
  copy(): void;
  replace(): void;
  clear(): void;
  full(): void;
  close(): void;
}

const ACTION_ICONS: Record<ResultAction, IconName> = { copy: 'copy', replace: 'replace', clear: 'clear', full: 'expand', close: 'close' };

/** Header (operation + scope), messages, output, and actions. Built once, updated in place. */
export class ResultSurface {
  readonly title = element('h2', 'result-title');
  readonly output = element('pre', 'result-output');
  readonly actions = element('div', 'result-actions');
  private readonly operation = element('span', 'result-operation');
  private readonly scope = element('span', 'result-scope');
  private readonly messages = element('div', 'result-messages');
  private readonly buttons = new Map<ResultAction, ReturnType<typeof actionButton>>();
  private messageKey = '';

  constructor(readonly root: HTMLElement, titleId: string, order: readonly ResultAction[], handlers: ResultHandlers) {
    this.title.id = titleId;
    this.title.append(this.operation, this.scope);
    const head = element('header', 'result-head');
    head.append(this.title);
    this.output.tabIndex = 0;
    this.messages.hidden = true;
    for (const id of order) {
      const entry = actionButton(ACTION_ICONS[id], () => handlers[id](), `result-action action-${id}`);
      entry.button.dataset.action = id;
      this.buttons.set(id, entry);
      this.actions.append(entry.button);
    }
    root.append(head, this.messages, this.output, this.actions);
  }

  localize(text: Text): void {
    const ui = text.ui;
    const labels: Record<ResultAction, string> = { copy: ui.copy, replace: ui.replaceInput, clear: ui.clear, full: ui.showFullResult, close: ui.close };
    for (const [id, entry] of this.buttons) setActionLabel(entry, labels[id]);
    this.output.dataset.empty = ui.noInput;
  }

  render(result: Result, text: Text, draft: string): void {
    const ui = text.ui;
    setText(this.operation, result.operation);
    setText(this.scope, result.scope === 'selection' ? ui.selection : ui.entireInput);
    this.scope.classList.toggle('selection', result.scope === 'selection');
    const notes: (readonly [string, string])[] = [];
    if (result.error) notes.push(['error', result.error]);
    for (const issue of result.issues) notes.push(['warning', issue]);
    if (result.tagCount !== null) notes.push(['note', ui.invisibleResult(result.tagCount)]);
    const key = JSON.stringify(notes);
    if (key !== this.messageKey) {
      this.messageKey = key;
      this.messages.replaceChildren(...notes.map(([kind, value]) => element('p', `result-message ${kind}`, value)));
      this.messages.hidden = notes.length === 0;
    }
    setText(this.output, result.output);
    const unusable = !result.output || Boolean(result.error);
    this.setDisabled('copy', unusable);
    this.setDisabled('replace', unusable);
    this.setDisabled('clear', !draft);
    this.setDisabled('full', !result.output);
  }

  private setDisabled(id: ResultAction, disabled: boolean): void {
    const node = this.buttons.get(id)?.button;
    if (node && node.disabled !== disabled) node.disabled = disabled;
  }
}

function setText(node: HTMLElement, value: string): void {
  if (node.textContent !== value) node.textContent = value;
}
export interface FullResultHooks {
  /** Rect the dialog grows out of and collapses into; null when the dock is not laid out. */
  anchor(): DOMRect | null;
  /** Called when Full Result opens or has finished closing, so the host can update inertness. */
  changed(open: boolean): void;
  /** Focus target when the control that opened Full Result is gone or disabled. */
  fallbackFocus(): HTMLElement;
}

const EASE_OUT = 'cubic-bezier(.2, .9, .25, 1)';
const EASE_IN = 'cubic-bezier(.4, 0, .7, .2)';

/**
 * Non-modal dialog so navigation chrome stays usable; the host makes the content behind it inert and
 * owns Tab containment. The glass surface clips from the dock's rect to its own, never fading.
 */
export class FullResult {
  readonly dialog = element('dialog', 'full-result glass');
  readonly scrim = element('div', 'scrim result-scrim');
  readonly surface: ResultSurface;
  private returnFocus: HTMLElement | null = null;
  private morph: Animation | null = null;
  private closing = false;

  constructor(handlers: ResultHandlers, private readonly hooks: FullResultHooks) {
    this.dialog.setAttribute('aria-labelledby', 'full-result-title');
    this.surface = new ResultSurface(this.dialog, 'full-result-title', ['copy', 'replace', 'clear', 'close'], handlers);
    this.scrim.hidden = true;
    this.scrim.addEventListener('click', () => this.close());
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
  }

  get isOpen(): boolean { return this.dialog.open && !this.closing; }

  open(): void {
    if (this.isOpen) return;
    const reopening = this.closing;
    this.closing = false;
    this.morph?.cancel();
    this.morph = null;
    if (!reopening) this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const from = reopening ? null : this.hooks.anchor();
    this.scrim.hidden = false;
    reflow(this.scrim);
    this.scrim.classList.add('visible');
    if (!this.dialog.open) this.dialog.show();
    this.hooks.changed(true);
    if (from && !reducedMotion()) this.morph = this.animate(from, true);
    queueMicrotask(() => { if (this.isOpen) this.surface.output.focus({ preventScroll: true }); });
  }

  close(): void {
    if (!this.isOpen) return;
    this.closing = true;
    this.scrim.classList.remove('visible');
    const to = this.hooks.anchor();
    if (!to || reducedMotion()) {
      this.finish();
      return;
    }
    this.morph?.cancel();
    const morph = this.animate(to, false);
    this.morph = morph;
    morph.finished.then(() => { if (this.morph === morph) this.finish(); }, () => undefined);
  }

  private finish(): void {
    const active = document.activeElement;
    const restore = !active || active === document.body || this.dialog.contains(active);
    this.morph?.cancel();
    this.morph = null;
    this.closing = false;
    this.dialog.close();
    this.scrim.classList.remove('visible');
    this.scrim.hidden = true;
    this.hooks.changed(false);
    const target = this.returnFocus;
    this.returnFocus = null;
    if (!restore) return;
    const usable = target?.isConnected && !(target instanceof HTMLButtonElement && target.disabled) && !target.closest('[inert], [hidden]');
    (usable && target ? target : this.hooks.fallbackFocus()).focus({ preventScroll: true });
  }

  /** Clip from (or to) the anchor rect, keeping the dock's corner radius while in motion. */
  private animate(anchor: DOMRect, opening: boolean): Animation {
    const box = this.dialog.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(this.dialog).borderTopLeftRadius) || 0;
    const top = Math.max(0, anchor.top - box.top);
    const right = Math.max(0, box.right - anchor.right);
    const bottom = Math.max(0, box.bottom - anchor.bottom);
    const left = Math.max(0, anchor.left - box.left);
    const collapsed = `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius}px)`;
    const fitted = `inset(0px 0px 0px 0px round ${radius}px)`;
    // The last stretch releases the clip so the shadow fades in instead of appearing at the end.
    const released = `inset(-48px -48px -48px -48px round ${radius + 48}px)`;
    const frames: Keyframe[] = opening
      ? [{ clipPath: collapsed, offset: 0 }, { clipPath: fitted, offset: .86 }, { clipPath: released, offset: 1 }]
      : [{ clipPath: released, offset: 0 }, { clipPath: fitted, offset: .14 }, { clipPath: collapsed, offset: 1 }];
    return this.dialog.animate(frames, { duration: opening ? 380 : 260, easing: opening ? EASE_OUT : EASE_IN, fill: opening ? 'none' : 'forwards' });
  }
}
