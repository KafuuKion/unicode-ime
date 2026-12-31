// The results dock and Full Result. Both render the same surface; Full Result morphs out of the dock.
import type { messages } from '../localization.js';
import { actionButton, element, icon, reducedMotion, reflow, setActionLabel, type IconName } from './dom.js';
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
  private readonly resultLabel = element('span');
  private readonly operation = element('span', 'result-operation');
  private readonly scope = element('span', 'result-scope');
  private readonly messages = element('div', 'result-messages');
  private readonly notes = element('div', 'result-notes');
  private readonly dictionaryStatus = element('p', 'result-message');
  private readonly buttons = new Map<ResultAction, ReturnType<typeof actionButton>>();
  private messageKey = '';

  constructor(readonly root: HTMLElement, titleId: string, order: readonly ResultAction[], handlers: ResultHandlers) {
    this.title.id = titleId;
    const label = element('span', 'result-label');
    label.append(icon('terminal'), this.resultLabel);
    this.title.append(label, this.operation, this.scope);
    const head = element('header', 'result-head');
    head.append(this.title);
    this.output.tabIndex = 0;
    this.messages.hidden = true;
    this.dictionaryStatus.setAttribute('role', 'status');
    this.messages.append(this.notes, this.dictionaryStatus);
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
    setText(this.resultLabel, ui.result);
    const labels: Record<ResultAction, string> = { copy: ui.copy, replace: ui.replaceInput, clear: ui.clear, full: ui.showFullResult, close: ui.close };
    for (const [id, entry] of this.buttons) setActionLabel(entry, labels[id]);
  }

  render(result: Result, text: Text, draft: string): void {
    const ui = text.ui;
    setText(this.operation, result.operation);
    if (this.operation.title !== result.operation) this.operation.title = result.operation;
    setText(this.scope, result.scope === 'selection' ? ui.selection : ui.entireInput);
    this.scope.classList.toggle('selection', result.scope === 'selection');
    const notes: (readonly [string, string])[] = [];
    if (result.error) notes.push(['error', result.error]);
    for (const issue of result.issues) notes.push(['warning', issue]);
    if (result.tagCount !== null) notes.push(['note', ui.invisibleResult(result.tagCount)]);
    const key = notes.length ? JSON.stringify(notes) : '';
    if (key !== this.messageKey) {
      this.messageKey = key;
      // Imported text can produce more warnings than a function call can accept as arguments.
      const fragment = document.createDocumentFragment();
      for (const [kind, value] of notes) fragment.append(element('p', `result-message ${kind}`, value));
      this.notes.replaceChildren(fragment);
    }
    setHidden(this.notes, notes.length === 0);
    const status = result.hanDictionaryStatus;
    const loading = status === 'loading';
    const failed = status === 'failed';
    const statusText = loading ? ui.hanDictionaryLoading
      : failed ? (navigator.onLine ? ui.hanDictionaryFailed : ui.hanDictionaryOffline)
      : status === 'checking' ? ui.hanDictionaryChecking
      : status ? ui.hanDictionaryNeeded : '';
    setHidden(this.messages, !status && notes.length === 0);
    setHidden(this.dictionaryStatus, !status);
    this.dictionaryStatus.classList.toggle('error', failed);
    setText(this.dictionaryStatus, statusText);
    setHidden(this.output, Boolean(status));
    const lang = result.output ? result.lang : null;
    if (lang !== this.output.getAttribute('lang')) {
      if (lang) this.output.lang = lang;
      else this.output.removeAttribute('lang');
    }
    if (!result.output) this.output.dataset.empty = draft ? ui.emptyResult : ui.noInput;
    this.output.classList.toggle('typeset', Boolean(result.layout));
    this.output.classList.toggle('banner-text', result.layout?.banner ?? false);
    this.output.classList.toggle('box-drawing', result.layout?.compact ?? false);
    this.output.style.fontFamily = result.layout?.font ?? '';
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

function setHidden(node: HTMLElement, hidden: boolean): void {
  if (node.hidden !== hidden) node.hidden = hidden;
}
export interface FullResultHooks {
  /** The dock: its rect is where Full Result grows from and settles back into; null when not laid out. */
  anchor(): { readonly rect: DOMRect; readonly output: HTMLElement } | null;
  /** Called when Full Result opens or has finished closing, so the host can update inertness. */
  changed(open: boolean): void;
  /** Focus target when the control that opened Full Result is gone or disabled. */
  fallbackFocus(): HTMLElement;
}

// Gentle at both ends, so neither the departure nor the arrival cuts off. A flight redirected mid-air
// keeps its speed and only settles at the new end. MORPH_MS matches the Settings popover's spring and
// the result scrim's CSS transition.
const MORPH_MS = 360;
const EASE = 'cubic-bezier(.4, 0, .2, 1)';
const SETTLE = 'cubic-bezier(.2, .7, .3, 1)';
const MIN_MS = 180;

interface Flight { readonly from: DOMRect; readonly to: DOMRect; readonly easing: string; readonly duration: number; }

/**
 * Non-modal dialog so navigation chrome stays usable; the host makes the content behind it inert and
 * owns Tab containment. The dock and Full Result share one layout, so opening moves and resizes the
 * glass itself from the dock's rect to its own (and back), with text and shadow visible throughout.
 */
export class FullResult {
  readonly dialog = element('dialog', 'full-result glass');
  readonly scrim = element('div', 'scrim result-scrim');
  readonly surface: ResultSurface;
  private returnFocus: HTMLElement | null = null;
  private morph: Animation | null = null;
  private flight: Flight | null = null;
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
    const elapsed = this.elapsed();
    const anchor = this.hooks.anchor();
    // Reversing a collapse starts from wherever the glass is now.
    const from = reopening ? this.dialog.getBoundingClientRect() : anchor?.rect ?? null;
    this.closing = false;
    this.stopMorph();
    if (!reopening) this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.scrim.hidden = false;
    reflow(this.scrim);
    this.scrim.classList.add('visible');
    if (!this.dialog.open) this.dialog.show();
    this.hooks.changed(true);
    if (from && !reducedMotion()) this.run(from, this.dialog.getBoundingClientRect(), reopening ? Math.max(MIN_MS, elapsed) : MORPH_MS);
    // At the first frame both outputs have the dock's size, so the same offset shows the same lines.
    if (!reopening && anchor) this.surface.output.scrollTop = anchor.output.scrollTop;
    queueMicrotask(() => { if (this.isOpen) this.surface.output.focus({ preventScroll: true }); });
  }

  close(): void {
    if (!this.isOpen) return;
    const from = this.dialog.getBoundingClientRect();
    const elapsed = this.morph ? this.elapsed() : MORPH_MS;
    this.closing = true;
    this.scrim.classList.remove('visible');
    const anchor = this.hooks.anchor();
    if (anchor) anchor.output.scrollTop = this.surface.output.scrollTop;
    this.stopMorph();
    if (!anchor || reducedMotion()) {
      this.finish();
      return;
    }
    this.run(from, anchor.rect, Math.max(MIN_MS, elapsed));
  }

  /** Re-aims a flight in progress when the viewport or the dock moves (e.g. the phone keyboard closing). */
  relayout(): void {
    const flight = this.flight;
    const morph = this.morph;
    if (!flight || !morph || morph.playState !== 'running') return;
    const elapsed = this.elapsed();
    const now = this.dialog.getBoundingClientRect();
    this.stopMorph();
    const to = this.closing ? this.hooks.anchor()?.rect : this.dialog.getBoundingClientRect();
    if (!to) {
      if (this.closing) this.finish();
      return;
    }
    if (sameRect(to, flight.to)) this.run(flight.from, flight.to, flight.duration, flight.easing, elapsed);
    else this.run(now, to, Math.max(MIN_MS, flight.duration - elapsed), SETTLE);
  }

  private finish(): void {
    const active = document.activeElement;
    const restore = !active || active === document.body || this.dialog.contains(active);
    this.stopMorph();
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

  /**
   * Moves and resizes the dialog between two viewport rects. Both keyframes pin the same constraints,
   * so the glass passes through every size in between and its layout reflows naturally on the way.
   */
  private run(from: DOMRect, to: DOMRect, duration: number, easing = EASE, startAt = 0): void {
    const frame = (rect: DOMRect): Keyframe => ({
      top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px`,
      right: 'auto', bottom: 'auto', margin: '0px', minWidth: '0px', maxWidth: 'none', minHeight: '0px', maxHeight: 'none',
    });
    const morph = this.dialog.animate([frame(from), frame(to)], { duration, easing, fill: this.closing ? 'forwards' : 'none' });
    if (startAt) morph.currentTime = startAt;
    this.morph = morph;
    this.flight = { from, to, easing, duration };
    morph.finished.then(() => { if (this.morph === morph && this.closing) this.finish(); }, () => undefined);
  }

  private stopMorph(): void {
    this.morph?.cancel();
    this.morph = null;
    this.flight = null;
  }

  private elapsed(): number {
    const time = this.morph?.currentTime;
    return typeof time === 'number' ? time : 0;
  }
}

function sameRect(a: DOMRect, b: DOMRect): boolean {
  return Math.abs(a.top - b.top) < .5 && Math.abs(a.left - b.left) < .5 && Math.abs(a.width - b.width) < .5 && Math.abs(a.height - b.height) < .5;
}
