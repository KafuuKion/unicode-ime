import test from 'node:test';
import assert from 'node:assert/strict';
import { expand, PageFade, resizeCards } from '../src/ui/motion.js';

interface AnimationStub {
  keyframes: Keyframe[];
  cancelled: boolean;
  cancel(): void;
  onfinish?: () => void;
}

function withMotion(run: (context: {
  page: HTMLElement; animations: AnimationStub[]; state: { reduced: boolean; hidden: boolean; opacity: number };
}) => void): void {
  const state = { reduced: false, hidden: false, opacity: 1 };
  const animations: AnimationStub[] = [];
  const page = {
    animate(keyframes: Keyframe[]) {
      const animation: AnimationStub = { keyframes, cancelled: false, cancel() { this.cancelled = true; } };
      animations.push(animation);
      return animation;
    },
  } as unknown as HTMLElement;
  const globals = {
    matchMedia: () => ({matches: state.reduced}),
    document: state,
    getComputedStyle: () => ({opacity: String(state.opacity)}),
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, {configurable: true, value});
  }
  try { run({page, animations, state}); } finally {
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test('only the last page requested during fade-out mounts, at zero opacity', () => {
  withMotion(({page, animations, state}) => {
    const fade = new PageFade(page);
    const seen: string[] = [];
    fade.show(() => seen.push('art'), false);
    fade.show(() => seen.push('kaomoji'), false);
    assert.deepEqual(seen, []);
    assert.equal(animations.length, 1);
    assert.deepEqual(animations[0]!.keyframes, [{opacity:1}, {opacity:0}]);
    state.opacity = 0;
    animations[0]!.onfinish!();
    assert.deepEqual(seen, ['kaomoji']);
    assert.deepEqual(animations[1]!.keyframes, [{opacity:0}, {opacity:1}]);
    animations[1]!.onfinish!();
    assert.ok(animations.every(a => a.cancelled));
  });
});

test('shared chrome stays out of both fades and the incoming catalog is resolved after swapping', () => {
  withMotion(({page, animations}) => {
    const fade = new PageFade(page);
    const targets: string[] = [];
    function part(name: string): HTMLElement {
      return { animate(...args) { targets.push(name); return page.animate(...args); } } as HTMLElement;
    }
    const title = part('title'), styles = part('styles'), transforms = part('transforms');
    let catalog = styles;
    fade.show(() => { catalog = transforms; }, false, () => [title, catalog]);
    assert.deepEqual(targets, ['title', 'styles']);
    animations[0]!.onfinish!();
    assert.deepEqual(targets, ['title', 'styles', 'title', 'transforms']);
    assert.deepEqual(animations[3]!.keyframes, [{opacity:0}, {opacity:1}]);
    animations[2]!.onfinish!();
    assert.equal(animations.length, 4);
    assert.ok(animations.every(a => a.cancelled));
  });
});

test('changing between a partial and a whole page fade cancels every old target', () => {
  withMotion(({page, animations, state}) => {
    const fade = new PageFade(page);
    const title = { animate: page.animate } as HTMLElement;
    const catalog = { animate: page.animate } as HTMLElement;
    let route = 'styles';
    fade.show(() => { route = 'transformations'; }, false, () => [title, catalog]);
    state.opacity = .6;
    fade.show(() => { route = 'art'; }, false);
    assert.ok(animations[0]!.cancelled && animations[1]!.cancelled);
    animations[0]!.onfinish!();
    assert.equal(route, 'styles');
    animations[2]!.onfinish!();
    assert.equal(route, 'art');
    animations[3]!.onfinish!();
    assert.ok(animations.every(a => a.cancelled));
  });
});

test('returning to the current page reverses the fade and discards stale completions', () => {
  withMotion(({page, animations, state}) => {
    const fade = new PageFade(page);
    const seen: string[] = [];
    fade.show(() => seen.push('art'), false);
    state.opacity = .45;
    fade.show(() => seen.push('current'), true);
    animations[0]!.onfinish!();
    assert.deepEqual(seen, ['current']);
    assert.deepEqual(animations[1]!.keyframes, [{opacity:.45}, {opacity:1}]);
    state.opacity = .6;
    fade.show(() => seen.push('transforms'), false);
    animations[1]!.onfinish!();
    assert.deepEqual(animations[2]!.keyframes, [{opacity:.6}, {opacity:0}]);
    assert.equal(animations[2]!.cancelled, false);
  });
});

test('reduced motion and background navigation apply immediately without a delayed swap', () => {
  withMotion(({page, animations, state}) => {
    const fade = new PageFade(page);
    let shown = '';
    fade.show(() => { shown = 'old'; }, false);
    state.reduced = true;
    fade.show(() => { shown = 'new'; }, false);
    animations[0]!.onfinish!();
    assert.equal(shown, 'new');
    state.reduced = false;
    state.hidden = true;
    fade.show(() => { shown = 'background'; }, false);
    assert.equal(shown, 'background');
    assert.equal(animations.length, 1);
  });
});

test('collapsed panels become inert immediately and identical updates do not restart them', () => {
  let open = false, toggles = 0;
  const node = { inert: true, classList: {
    contains() {return open;},
    toggle(_token: string, flag: boolean) {open = flag; toggles++;},
  }} as unknown as HTMLElement;
  expand(node, true);
  expand(node, true);
  assert.equal(node.inert, false);
  expand(node, false);
  expand(node, false);
  assert.equal(node.inert, true);
  assert.equal(toggles, 2);
});

test('a changed card pushes later cards in flow and only extra heading movement needs compensation', () => {
  withMotion(({page, animations}) => {
    let changed = false;
    const card = (before: number[], after: number[]) => ({
      isConnected: true, animate: page.animate,
      getBoundingClientRect() { const [top, height] = changed ? after : before; return {top, height}; },
    } as unknown as HTMLElement);
    resizeCards([card([0,0],[20,70]),card([100,140],[250,70]),card([256,120],[336,120])], () => {changed=true;});
    assert.equal(animations.length, 3);
    assert.equal(animations[1]!.keyframes[0]!.translate, '0 -80px');
    assert.equal(animations[2]!.keyframes[0]!.translate, '0 -80px');
    assert.equal(animations[2]!.keyframes[1]!.translate, '0 0');
  });
});

test('only mobile document scrolling shows the top edge, which retires on idle, top and resize', async () => {
  const { trackScrollEdge } = await import('../src/ui/layout.js');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  const media = Object.assign(new EventTarget(), { matches: true });
  let idle: (() => void) | undefined;
  let active = false;
  const win = Object.assign(new EventTarget(), {
    scrollY: 0,
    setTimeout(fn: () => void, delay: number) { assert.equal(delay, 100); idle = fn; return 1; },
    clearTimeout() { idle = undefined; },
  });
  Object.defineProperty(globalThis, 'window', {value: win, configurable: true});
  Object.defineProperty(globalThis, 'matchMedia', {value: () => media, configurable: true});
  try {
    trackScrollEdge({classList: { add() {active = true;}, remove() {active = false;} }} as unknown as HTMLElement);
    const scroll = (y: number): void => { win.scrollY = y; win.dispatchEvent(new Event('scroll')); };
    assert.equal(active, false);
    scroll(40);
    assert.equal(active, true);
    idle!();
    assert.equal(active, false);
    scroll(10);
    assert.equal(active, true);
    scroll(0);
    assert.equal(active, false);
    scroll(-2);
    assert.equal(active, false);
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    scroll(200);
    assert.equal(active, false);
  } finally {
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (oldMedia) Object.defineProperty(globalThis, 'matchMedia', oldMedia);
    else Reflect.deleteProperty(globalThis, 'matchMedia');
  }
});
