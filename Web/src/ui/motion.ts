import { element, reducedMotion } from './dom.js';

/** A real grid track keeps everything below the panel in flow, even when the
 *  user reverses a transition or the contents wrap at a narrow width. */
export function disclosure(content: HTMLElement, tag: 'div' | 'li' = 'div'): HTMLElement {
  const panel = element(tag, tag === 'li' ? 'row disclosure' : 'disclosure');
  const inner = element('div', 'disclosure-inner');
  inner.append(content);
  panel.append(inner);
  panel.inert = true;
  return panel;
}

export function expand(panel: HTMLElement, open: boolean): void {
  if (panel.classList.contains('open') === open) return;
  panel.inert = !open;
  panel.classList.toggle('open', open);
}

const sizes = new WeakMap<HTMLElement, Animation>();
/** Resize an existing card when its contents are replaced rather than toggled. */
export function resizeCards(cards: HTMLElement[], change: () => void): void {
  if (!cards[0]?.isConnected || reducedMotion()) { change(); return; }
  const before = cards.map(card => card.getBoundingClientRect());
  for (const card of cards) sizes.get(card)?.cancel();
  change();
  const after = cards.map(card => card.getBoundingClientRect());
  let preceding = 0;
  cards.forEach((card, index) => {
    const from = before[index]!, to = after[index]!;
    if (!to.height || !card.animate) return;
    // Height changes already push later rows in normal flow. Compensate only
    // for extra movement from headings, gaps or an entire group disappearing.
    const offset = from.height ? from.top - to.top - preceding : 0;
    preceding += from.height - to.height;
    if (from.height === to.height && Math.abs(offset) < .1) return;
    const animation = card.animate([
      { height: from.height + 'px', translate: '0 ' + offset + 'px', opacity: from.height ? 1 : 0 },
      { height: to.height + 'px', translate: '0 0', opacity: 1 },
    ], { duration: 280, easing: 'cubic-bezier(.2,.82,.2,1)' });
    sizes.set(card, animation);
    animation.onfinish = () => { if (sizes.get(card) === animation) sizes.delete(card); };
  });
}

type FadeTargets = () => readonly [HTMLElement, ...HTMLElement[]];

/** Resolve the changing parts again after the swap: an incoming catalog can have
 *  different groups. The first target drives the timing of its whole set. */
export class PageFade {
  private animations: Animation[] = [];
  private targets: readonly HTMLElement[] = [];
  private pending: { swap: () => void; resolve: FadeTargets } | null = null;

  constructor(private readonly page: HTMLElement) {}

  show(swap: () => void, same: boolean, resolve: FadeTargets = () => [this.page]): void {
    if (reducedMotion() || document.hidden || !this.page.animate) {
      this.pending = null;
      this.clear();
      swap();
      return;
    }
    if (same) {
      if (this.pending) {
        this.pending = null;
        this.fade(1, this.targets);
      }
      swap();
      return;
    }
    const targets = resolve();
    const leaving = this.pending !== null;
    this.pending = { swap, resolve };
    // A rapid change to a standalone destination can change the fade scope.
    if (leaving && targets.length === this.targets.length && targets.every((el, i) => el === this.targets[i])) return;
    this.fade(0, targets);
  }

  private clear(): void {
    for (const animation of this.animations) animation.cancel();
    this.animations = [];
    this.targets = [];
  }

  private fade(to: 0 | 1, targets: readonly HTMLElement[], start?: number): void {
    const from = start ?? Number(getComputedStyle(this.targets[0] ?? this.page).opacity);
    this.clear();
    this.targets = targets;
    this.animations = targets.map(el => el.animate([{ opacity: from }, { opacity: to }], {
      duration: to ? 140 : 100, easing: to ? 'ease-out' : 'ease-in', fill: 'forwards',
    }));
    const lead = this.animations[0]!;
    lead.onfinish = () => {
      if (this.animations[0] !== lead) return;
      const pending = this.pending;
      if (!pending) { this.clear(); return; }
      this.pending = null;
      try { pending.swap(); } finally { this.fade(1, pending.resolve(), 0); }
    };
  }
}
