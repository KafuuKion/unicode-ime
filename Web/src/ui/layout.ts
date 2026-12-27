// Keeps fixed chrome attached to the visual viewport on phones, where the on-screen keyboard shrinks
// the visible area without resizing the layout viewport.
import { isCompact, isTextInputTarget } from './dom.js';

// Keep a stationary toolbar crisp. Only document scrolling activates the edge,
// not scrolling inside an editor, dialog or the independent kaomoji grid.
export function trackScrollEdge(edge: HTMLElement): void {
  const compact = matchMedia('(max-width: 759px)');
  let timer = 0;
  const stop = (): void => {
    window.clearTimeout(timer);
    edge.classList.remove('active');
  };
  const scroll = (): void => {
    if (window.scrollY <= 0) { stop(); return; }
    edge.classList.add('active');
    window.clearTimeout(timer);
    timer = window.setTimeout(stop, 100);
  };
  const sync = (): void => {
    stop();
    if (compact.matches) window.addEventListener('scroll', scroll, { passive: true });
    else window.removeEventListener('scroll', scroll);
  };
  compact.addEventListener('change', sync);
  window.addEventListener('pagehide', stop);
  sync();
}

export class LayoutSync {
  private frame = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly shelf: HTMLElement,
    private readonly dock: HTMLElement,
    private readonly onKeyboard: (open: boolean) => void,
    private readonly onLayout: () => void = () => undefined,
  ) {
    const schedule = (): void => this.schedule();
    window.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    window.addEventListener('focusin', schedule);
    window.addEventListener('focusout', () => queueMicrotask(schedule));
    window.visualViewport?.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('scroll', schedule);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(); });
    try {
      (navigator as Navigator & { virtualKeyboard?: EventTarget }).virtualKeyboard?.addEventListener('geometrychange', schedule);
    } catch {
      // The VirtualKeyboard API is optional.
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(shelf);
    observer.observe(dock);
    this.schedule();
  }

  schedule(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.apply();
    });
  }

  private apply(): void {
    const viewport = window.visualViewport;
    const height = viewport?.height ?? window.innerHeight;
    const top = Math.max(0, viewport?.offsetTop ?? 0);
    const bottom = Math.max(0, window.innerHeight - top - height);
    const compact = isCompact();
    const style = this.root.style;
    style.setProperty('--visual-viewport-bottom', `${bottom}px`);
    style.setProperty('--visible-viewport-height', `${height}px`);
    const shelf = this.shelf.getBoundingClientRect().height;
    if (compact && shelf > 0) style.setProperty('--mobile-shelf-height', `${shelf}px`);
    const dock = this.dock.offsetHeight;
    if (dock > 0) style.setProperty('--dock-height', `${dock}px`);
    const keyboard = compact && (isTextInputTarget(document.activeElement) || bottom > 40);
    if (this.root.classList.contains('keyboard-open') !== keyboard) {
      this.root.classList.toggle('keyboard-open', keyboard);
      this.onKeyboard(keyboard);
    }
    // iOS Safari can leave fixed layers at stale positions after the keyboard moves; a sub-pixel
    // nudge forces them to repaint against the new visual viewport.
    if (compact) {
      this.root.classList.add('refreshing-fixed-layout');
      void this.shelf.offsetHeight;
      this.root.classList.remove('refreshing-fixed-layout');
    }
    this.onLayout();
  }
}
