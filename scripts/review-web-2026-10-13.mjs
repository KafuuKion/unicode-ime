import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import ts from '../Web/node_modules/typescript/lib/typescript.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'data/review-2026-10-13/web-probes.json');
const output = { timestamp: new Date().toISOString(), scope: 'Source-level VM probes; no real browser UI acceptance', nodeVersion: process.version, checks: [] };
function loadSources(stored = {}) {
  const cache = new Map();
  const storage = { getItem: () => JSON.stringify(stored), setItem: () => {} };
  const browserDocument = { activeElement: {}, addEventListener() {}, visibilityState: 'visible' };
  class HTMLElement { matches() { return false; } }
  const browserNavigator = { languages: ['en'], serviceWorker: { controller: {} } };
  const common = { Intl, URL, crypto: webcrypto, localStorage: storage, navigator: browserNavigator, TextEncoder, TextDecoder, Uint8Array, Uint32Array, HTMLElement, document: browserDocument, window: { addEventListener() {} }, setTimeout, queueMicrotask };
  function load(relative) {
    const filename = path.resolve(root, 'Web/src', relative);
    if (cache.has(filename)) return cache.get(filename);
    const exports = {};
    cache.set(filename, exports);
    const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
    const context = { ...common, exports, require: specifier => load(path.relative(path.join(root, 'Web/src'), path.resolve(path.dirname(filename), specifier.replace(/\.js$/, '.ts')))) };
    vm.runInNewContext(source, context, { filename });
    return exports;
  }
  return { load, document: browserDocument, navigator: browserNavigator };
}

for (const [stored, method] of [[{ favoriteStyles: null }, 'renderStyles'], [{ selectedStyle: null }, 'currentResult']]) {
  const { load } = loadSources(stored);
  const { UnicodeImeApp } = load('ui/app.ts');
  const { AppModel } = load('state/model.ts');
  const app = Object.create(UnicodeImeApp.prototype);
  app.model = new AppModel();
  try { app[method](); output.checks.push({ test: 'malformed_preferences', stored, method, result: 'no error' }); }
  catch (error) { output.checks.push({ test: 'malformed_preferences', stored, method, result: String(error) }); }
}

{
  const { load, navigator } = loadSources({ autoUpdate: false });
  const { UnicodeImeApp } = load('ui/app.ts');
  const { AppModel } = load('state/model.ts');
  let workerStateListenerCount = 0;
  const worker = { state: 'installing', addEventListener(event) { if (event === 'statechange') workerStateListenerCount++; } };
  const registration = { installing: worker, waiting: null, addEventListener() {} };
  const app = Object.create(UnicodeImeApp.prototype);
  app.model = new AppModel();
  app.offerUpdate = () => {};
  app.checkForUpdate = async () => {};
  navigator.serviceWorker.controller = {};
  app.attachServiceWorker(registration);
  output.checks.push({ test: 'already_installing_worker_observation', registrationInstallingAtAttach: true, workerStateListenerCount });
}

{
  const { load, document } = loadSources();
  const { UnicodeImeApp } = load('ui/app.ts');
  const app = Object.create(UnicodeImeApp.prototype);
  const textArea = {};
  app.settingsPanel = { classList: { contains: () => false } };
  app.resultDialog = { open: true };
  app.textarea = textArea;
  let preventDefaultCalled = false, copyResultCalled = false;
  app.copyResult = async () => { copyResultCalled = true; };
  const outputPre = {};
  document.activeElement = outputPre;
  app.keyDown({ key: 'c', metaKey: true, ctrlKey: false, target: outputPre, preventDefault() { preventDefaultCalled = true; } });
  output.checks.push({ test: 'cmd_c_in_result_text', focusedTarget: 'result pre with a user text selection', preventDefaultCalled, copyResultCalled, note: 'Method has no window.getSelection check, so any selected substring is overridden.' });
}

{
  const listeners = new Map(), deleted = [];
  const caches = { keys: async () => ['unrelated-app-shell-v1', 'unicode-ime-shell-old', 'unicode-ime-shell-__BUILD_VERSION__'], delete: async key => { deleted.push(key); return true; } };
  const self = { addEventListener: (event, handler) => listeners.set(event, handler), clients: { claim: async () => {} } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'Web/public/service-worker.js'), 'utf8'), { self, caches, URL });
  let activation;
  listeners.get('activate')({ waitUntil: promise => { activation = promise; } });
  await activation;
  output.checks.push({ test: 'service_worker_cache_cleanup', unrelatedCacheDeleted: deleted.includes('unrelated-app-shell-v1'), deleted });
}

{
  const { load } = loadSources();
  const { encodeIDN, decodeIDN } = load('core/idn.ts');
  for (const input of ['1234', 'example.123', '1.2.3', '001.002.003.004', '1.2.3.0x4']) {
    const result = { test: 'numeric_idn_cross_platform', input };
    for (const [name, conversion] of [['encode', encodeIDN], ['decode', decodeIDN]]) {
      try { result[name] = { output: conversion(input) }; } catch (error) { result[name] = { error: String(error) }; }
    }
    output.checks.push(result);
  }
}

{
  const { load } = loadSources();
  const { HOST_STYLE_ORDER, transformTextStyle } = load('core/textStyles.ts');
  const sizes = [10000, 100000];
  for (const length of sizes) {
    const input = 'a'.repeat(length);
    const started = performance.now();
    let totalOutputCodeUnits = 0;
    for (const style of HOST_STYLE_ORDER) totalOutputCodeUnits += transformTextStyle(input, style).length;
    output.checks.push({ test: 'style_catalog_conversion_benchmark', inputCodeUnits: length, styleCount: HOST_STYLE_ORDER.length, totalOutputCodeUnits, elapsedMs: Math.round((performance.now() - started) * 100) / 100, note: 'CPU conversions only; excludes DOM construction/layout; not a browser latency measurement.' });
  }
  const { AppModel } = load('state/model.ts');
  const model = new AppModel();
  model.replaceDraft('a'.repeat(100000), 'Import');
  for (let i = 0; i < 100; i++) model.replaceDraft(model.draft + 'a', 'Edit Text');
  output.checks.push({ test: 'undo_full_snapshots', initialDraftCodeUnits: 100000, edits: 100, snapshotCount: model.past.length, snapshotCodeUnits: model.past.reduce((total, snapshot) => total + snapshot.text.length, 0), note: 'Logical retained characters; physical memory depends on engine string representation.' });
}

fs.writeFileSync(out, JSON.stringify(output, null, 2) + '\n');
process.stdout.write(JSON.stringify(output, null, 2) + '\n');
