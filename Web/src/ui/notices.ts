// Transient confirmations and the PWA update offer. Both float above the results dock.
import type { messages } from '../localization.js';
import type { Preferences } from '../state/preferences.js';
import { button, element, icon, reducedMotion, reflow } from './dom.js';

type Text = ReturnType<typeof messages>;

export class Toast {
  readonly root = button('', () => this.dismiss(), 'toast glass');
  private readonly glyph = element('span', 'toast-icon');
  private readonly label = element('span', 'toast-label');

  constructor() {
    this.root.hidden = true;
    this.root.tabIndex = -1;
    this.root.setAttribute('aria-live', 'polite');
    this.root.append(this.glyph, this.label);
    this.root.addEventListener('animationend', event => { if (event.animationName === 'toast') this.dismiss(); });
  }

  show(text: string, error = false): void {
    this.label.textContent = text;
    this.glyph.replaceChildren(icon(error ? 'alert' : 'check'));
    this.root.classList.toggle('error', error);
    this.root.hidden = false;
    this.root.classList.remove('visible');
    reflow(this.root);
    this.root.classList.add('visible');
  }

  dismiss(): void {
    this.root.classList.remove('visible');
    this.root.hidden = true;
  }
}

export interface UpdateHost {
  readonly text: Text;
  readonly preferences: Preferences;
  toast(text: string, error?: boolean): void;
}

/** Watches the service worker and offers a waiting version without touching the draft. */
export class UpdateController {
  readonly root = element('section', 'update-notice glass');
  private readonly heading = element('h2', 'update-heading');
  private readonly detail = element('p', 'update-detail');
  private readonly now = button('', () => this.apply(), 'pill-button prominent');
  private readonly later = button('', () => this.setVisible(false), 'pill-button');
  private registration: ServiceWorkerRegistration | null = null;
  private pending: ServiceWorker | null = null;
  private manualRequested = false;
  private applying = false;
  private readonly observed = new WeakSet<ServiceWorker>();

  constructor(private readonly host: UpdateHost) {
    this.root.hidden = true;
    this.root.setAttribute('aria-live', 'polite');
    this.root.setAttribute('aria-labelledby', 'update-heading');
    this.heading.id = 'update-heading';
    const badge = element('span', 'update-badge');
    badge.append(icon('spark'));
    const copy = element('div', 'update-copy');
    copy.append(this.heading, this.detail);
    const actions = element('div', 'update-actions');
    actions.append(this.later, this.now);
    this.root.append(badge, copy, actions);
    this.localize();
  }

  localize(): void {
    const ui = this.host.text.ui;
    this.heading.textContent = this.applying ? ui.updating : ui.updateReady;
    this.detail.textContent = ui.updateReadyDetail;
    this.now.textContent = ui.updateNow;
    this.later.textContent = ui.later;
  }

  attach(registration: ServiceWorkerRegistration): void {
    if (this.registration === registration) {
      this.observe(registration.installing);
      this.observe(registration.waiting);
      return;
    }
    this.registration = registration;
    registration.addEventListener('updatefound', () => { if (this.registration === registration) this.observe(registration.installing); });
    this.observe(registration.installing);
    this.observe(registration.waiting);
    if (this.host.preferences.autoUpdate) void this.check(false);
    window.addEventListener('online', () => { if (this.host.preferences.autoUpdate) void this.check(false); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.host.preferences.autoUpdate) void this.check(false);
    });
  }

  async check(manual: boolean): Promise<void> {
    if (manual) {
      this.manualRequested = true;
      this.host.toast(this.host.text.ui.checkingUpdate);
    }
    const registration = this.registration;
    if (!registration) {
      this.manualRequested = false;
      if (manual) this.host.toast(this.host.text.ui.updateCheckFailed, true);
      return;
    }
    try {
      await registration.update();
      if (registration.waiting && (this.host.preferences.autoUpdate || this.manualRequested)) this.offer(registration.waiting);
      else if (!registration.installing) {
        this.manualRequested = false;
        if (manual) this.host.toast(this.host.text.ui.updateCurrent);
      }
    } catch {
      this.manualRequested = false;
      if (manual) this.host.toast(this.host.text.ui.updateCheckFailed, true);
    }
  }

  setVisible(visible: boolean): void {
    if (visible) {
      this.root.hidden = false;
      reflow(this.root);
      this.root.classList.add('visible');
      return;
    }
    this.root.classList.remove('visible');
    setTimeout(() => { if (!this.root.classList.contains('visible')) this.root.hidden = true; }, reducedMotion() ? 0 : 260);
  }

  private observe(worker: ServiceWorker | null): void {
    if (!worker) return;
    const update = (): void => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller && (this.host.preferences.autoUpdate || this.manualRequested)) this.offer(worker);
      else if (worker.state === 'redundant') {
        this.manualRequested = false;
        if (this.pending === worker) {
          this.pending = null;
          this.setVisible(false);
        }
      }
    };
    if (!this.observed.has(worker)) {
      this.observed.add(worker);
      worker.addEventListener('statechange', update);
    }
    update();
  }

  private offer(worker: ServiceWorker): void {
    this.manualRequested = false;
    this.pending = worker;
    this.localize();
    this.setVisible(true);
  }

  private apply(): void {
    const worker = this.registration?.waiting ?? this.pending;
    if (!worker) return;
    this.applying = true;
    this.localize();
    this.now.disabled = true;
    this.later.disabled = true;
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    worker.postMessage({ type: 'SKIP_WAITING' });
  }
}
