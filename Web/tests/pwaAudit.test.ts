import test from 'node:test';
import assert from 'node:assert/strict';
import { messages } from '../src/localization.js';
import { DEFAULT_PREFERENCES } from '../src/state/preferences.js';
import { UpdateController } from '../src/ui/notices.js';
import { StandaloneView } from '../src/ui/standalone.js';
import type { AppModel } from '../src/state/model.js';

class NodeStub extends EventTarget {
  children: NodeStub[] = [];
  disabled = false;
  classList = { add() {}, remove() {}, contains() { return false; } };
  append(...nodes: NodeStub[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: NodeStub[]) {
    this.children = nodes;
    this.dispatchEvent(new Event('change'));
  }
  setAttribute() {}
}

const ui = messages('en').ui;
function scenario() {
  const node = () => new NodeStub();
  Object.defineProperties(globalThis, {
    document: { configurable: true, value: Object.assign(node(), { createElement: node, createElementNS: node }) },
    window: { configurable: true, value: node() },
    navigator: { configurable: true, value: { serviceWorker: Object.assign(node(), { controller: {} }) } },
    matchMedia: { configurable: true, value: () => ({ matches: true }) },
  });
  const notices: string[] = [];
  const updates = new UpdateController({
    text: messages('en'),
    preferences: { ...DEFAULT_PREFERENCES, autoUpdate: false },
    toast(text) { notices.push(text); },
  });
  const worker = Object.assign(new EventTarget(), { state: 'installing' });
  const registration = Object.assign(new EventTarget(), {
    installing: null as typeof worker | null,
    waiting: null as typeof worker | null,
    update: async () => {},
  });
  updates.attach(registration as unknown as ServiceWorkerRegistration);
  return { notices, updates, worker, registration };
}

test('manual checks offer an already downloaded version offline without another request', async () => {
  const { registration, worker, updates, notices } = scenario();
  worker.state = 'installed';
  registration.waiting = worker;
  let requests = 0;
  registration.update = async () => { requests++; throw new Error('offline'); };
  await updates.check(true);
  assert.equal(requests, 0);
  assert.equal(updates.root.hidden, false);
  assert.deepEqual(notices, []);
});

test('failed activation allows another attempt and a version activated in another tab clears the offer', async () => {
  const { registration, worker, updates, notices } = scenario();
  worker.state = 'installed';
  registration.waiting = worker;
  let attempts = 0;
  Object.assign(worker, { postMessage() { attempts++; throw new Error('worker no longer available'); } });
  await updates.check(true);
  const actions = (updates.root as unknown as NodeStub).children.at(-1)!;
  const now = actions.children.at(-1)!;
  now.dispatchEvent(new Event('click'));
  assert.equal(attempts, 1);
  assert.deepEqual(notices, [ui.updateCheckFailed]);
  assert.ok(actions.children.every(button => !button.disabled));
  registration.waiting = null;
  worker.state = 'activating';
  worker.dispatchEvent(new Event('statechange'));
  await new Promise(resolve => setTimeout(resolve, 1));
  assert.equal(updates.root.hidden, true);
});

test('a manual check joins an automatic request and reports the result once', async () => {
  const { registration, updates, notices } = scenario();
  let requests = 0;
  registration.update = async () => { requests++; };
  await Promise.all([updates.check(false), updates.check(true)]);
  assert.equal(requests, 1);
  assert.deepEqual(notices, [ui.checkingUpdate, ui.updateCurrent]);
});

test('manual check reports install failure, then accepts a successful retry without a conflicting toast', async () => {
  const { registration, worker, updates, notices } = scenario();
  registration.installing = worker;
  registration.dispatchEvent(new Event('updatefound'));
  await updates.check(true);
  registration.installing = null;
  worker.state = 'redundant';
  worker.dispatchEvent(new Event('statechange'));
  assert.deepEqual(notices, [ui.checkingUpdate, ui.updateCheckFailed]);

  registration.update = async () => {
    const retry = Object.assign(new EventTarget(), { state: 'installing' });
    registration.installing = retry;
    registration.dispatchEvent(new Event('updatefound'));
    registration.waiting = retry;
    registration.installing = null;
    retry.state = 'installed';
    retry.dispatchEvent(new Event('statechange'));
  };
  await updates.check(true);
  assert.equal(updates.root.hidden, false);
  assert.deepEqual(notices, [ui.checkingUpdate, ui.updateCheckFailed, ui.checkingUpdate]);
});

test('failed typesetting stylesheets are removed and rapid retries share one load', async () => {
  let removed = 0;
  let requests = 0;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement: () => Object.assign(new NodeStub(), { remove() { removed++; } }),
    head: { append(link: HTMLLinkElement) {
      if (link.href.endsWith('/typesetting/page.css')) requests++;
      link.onerror?.(new Event('error'));
    } },
  } });
  const view = new StandaloneView('typesetting', {
    text: messages('en'), locale: 'en', model: {} as AppModel,
    save() {}, update() {}, toast() {}, decorate() {},
  });
  const failure = () => new Promise<HTMLButtonElement>(resolve => {
    const changed = () => {
      if (view.root.children.length !== 2) return;
      view.root.removeEventListener('change', changed);
      resolve(view.root.children[1] as HTMLButtonElement);
    };
    view.root.addEventListener('change', changed);
  });
  const first = failure();
  view.show(true);
  view.show(false);
  view.show(true);
  const retry = await first;
  assert.equal(retry.textContent, ui.retry);
  assert.equal(requests, 1);
  const second = failure();
  retry.dispatchEvent(new Event('click'));
  retry.dispatchEvent(new Event('click'));
  await second;
  assert.equal(requests, 2);
  assert.equal(removed, 2);
});
