import type { Scenery } from '../../ui/app.js';
import { element, reducedMotion } from '../../ui/dom.js';
import {
  OUTLINE_COLUMNS, OUTLINE_ROWS, PUBLIC_SHAPES, REGIONS, awningArt, bandArt, cardBalloon, cardPool, characterBox, dotsArt,
  fieldArt, fieldFrame, outlineFrom, parseShapes, scatter, stageArt,
  type ArtNode, type Avoid, type BalloonShape, type Outline, type Random, type Tone,
} from './art.js';

const SVG = 'http://www.w3.org/2000/svg';
/** Paint that names a custom property must be a style: presentation attributes do not resolve var(). */
const PAINT = new Set(['fill', 'stroke', 'stop-color', 'opacity', 'fill-opacity', 'stroke-opacity']);

function build(art: ArtNode): SVGElement {
  const node = document.createElementNS(SVG, art.tag);
  for (const [name, value] of Object.entries(art.attrs)) {
    if (PAINT.has(name) && /var\(|calc\(/.test(value)) node.style.setProperty(name, value);
    else node.setAttribute(name, value);
  }
  for (const child of art.children) node.append(build(child));
  return node;
}

function layer(className: string, ...children: Node[]): HTMLDivElement {
  const node = element('div', className);
  node.append(...children);
  return node;
}

/** Loads the scenery's stylesheet beside this module, so nothing appears unstyled; a failure leaves no trace. */
function loadStyles(): Promise<void> {
  const link = element('link');
  link.rel = 'stylesheet';
  link.href = new URL('./scenery.css', import.meta.url).href;
  return new Promise((resolve, reject) => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => {
      link.remove();
      reject(new Error('The Snow Miku scenery stylesheet did not load'));
    }, { once: true });
    document.head.append(link);
  });
}

/** The local edition's sweet balloons; without them its scenery simply draws fewer. */
async function loadSweets(): Promise<BalloonShape[]> {
  try {
    const response = await fetch(new URL('./sweets.json', import.meta.url));
    return response.ok ? parseShapes(await response.json()) : [];
  } catch {
    return [];
  }
}

type Edition = 'public' | 'local';

/** Refill the same array in batches, drawing one independent 32-bit sample per call. */
export function createSceneryRandom(fill: (values: Uint32Array) => void = values => crypto.getRandomValues(values)): Random {
  const values = new Uint32Array(256);
  let next = values.length;
  return () => {
    if (next === values.length) {
      fill(values);
      next = 0;
    }
    return (values[next++] ?? 0) / 2 ** 32;
  };
}

/** A field of this launch's sprites, sized in the canvas's units and anchored at its bottom-right corner. It is laid
 *  out once: a resize only scales it with the scenery, and the window's edges show more or less of it. */
function field(shapes: readonly BalloonShape[], edition: Edition, random: Random, avoid?: Avoid): HTMLDivElement {
  const regions = REGIONS[edition];
  const { width, height } = fieldFrame(regions);
  const byId = new Map(shapes.map(shape => [shape.id, shape] as const));
  const node = layer('field', build(fieldArt(scatter(shapes, regions, random, avoid), byId, regions, 'sm-field-')));
  node.style.setProperty('--field-width', String(width));
  node.style.setProperty('--field-height', String(height));
  return node;
}

/** The character's outline from her decoded picture. A picture that will not decode is hidden, so nothing need keep
 *  clear of her; one that decodes but cannot be read is kept clear of whole. */
async function outline(image: HTMLImageElement): Promise<Outline | null> {
  try {
    await image.decode();
  } catch {
    return null;
  }
  const whole: Outline = { columns: OUTLINE_COLUMNS, rows: OUTLINE_ROWS, cells: Array.from({ length: OUTLINE_COLUMNS * OUTLINE_ROWS }, () => true) };
  try {
    const canvas = element('canvas');
    canvas.width = OUTLINE_COLUMNS;
    canvas.height = OUTLINE_ROWS;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return whole;
    context.drawImage(image, 0, 0, OUTLINE_COLUMNS, OUTLINE_ROWS);
    return outlineFrom(context.getImageData(0, 0, OUTLINE_COLUMNS, OUTLINE_ROWS).data);
  } catch {
    return whole;
  }
}

/** The local stage: the arch, the character over it as in the skin, and between them the field, scattered clear of
 *  her outline and the arch's ornaments once her picture is decoded. */
function stage(shapes: readonly BalloonShape[], random: Random): HTMLDivElement {
  const node = layer('stage', build(stageArt()));
  const picture = element('picture');
  const source = element('source');
  source.type = 'image/avif';
  source.srcset = new URL('./character.avif', import.meta.url).href;
  const image = element('img');
  image.alt = '';
  image.decoding = 'async';
  image.src = new URL('./character.webp', import.meta.url).href;
  image.addEventListener('error', () => { picture.hidden = true; }, { once: true });
  // The stage art is drawn in physical coordinates, so the character is placed in them too.
  const box = characterBox();
  picture.style.left = `${box.left * 100}%`;
  picture.style.top = `${box.top * 100}%`;
  picture.style.width = `${box.width * 100}%`;
  picture.style.height = `${box.height * 100}%`;
  picture.append(source, image);
  node.append(picture);
  void outline(image).then(found => {
    const scattered = field(shapes, 'local', random, { ornaments: true, outline: found });
    scattered.classList.add('arriving');
    node.insertBefore(scattered, picture);
  });
  return node;
}


/** Card balloons, drawn from the pool with a fresh tilt each and never the same pairing twice running. */
class CardBalloons {
  private readonly pool: readonly { readonly shape: BalloonShape; readonly tone: Tone }[];
  private readonly images = new Map<string, string>();
  private last = -1;

  constructor(shapes: readonly BalloonShape[], private readonly random: Random) {
    this.pool = cardPool(shapes);
  }

  private image(shape: BalloonShape, tone: Tone): string {
    const key = `${shape.id}-${tone}`;
    let url = this.images.get(key);
    if (!url) {
      url = `url("data:image/svg+xml,${encodeURIComponent(cardBalloon(shape, tone))}")`;
      this.images.set(key, url);
    }
    return url;
  }

  /** Ties one balloon to the leading edge of the host. */
  tie(host: HTMLElement): void {
    if (host.querySelector(':scope > .card-balloon') || !this.pool.length) return;
    let index = Math.floor(this.random() * this.pool.length);
    if (index === this.last && this.pool.length > 1) index = (index + 1 + Math.floor(this.random() * (this.pool.length - 1))) % this.pool.length;
    this.last = index;
    const choice = this.pool[index];
    if (!choice) return;
    const balloon = element('span', 'card-balloon leading');
    balloon.setAttribute('aria-hidden', 'true');
    const image = this.image(choice.shape, choice.tone);
    balloon.style.backgroundImage = `${image}, ${image}, ${image}`;
    // Uniform in (-20°, 20°), turning about the balloon's centre in its 1000×1400 frame.
    balloon.style.setProperty('--angle', `${(this.random() * 40 - 20).toFixed(2)}deg`);
    host.append(balloon);
  }
}

/** Match the page's fixed wallpaper in the two kaomoji edge strips. Reference the
 *  already drawn SVGs instead of scattering a second set of balloons or copying their paths. */
function linkWallpaper(scenery: HTMLElement, edges: HTMLElement): void {
  const paper = layer('scenery');
  edges.append(paper);
  let next = 0;
  function reference(node: Element): Node {
    if (node.localName === 'svg') {
      node.id ||= 'sm-paper-' + next++;
      const svg = document.createElementNS(SVG, 'svg');
      const use = document.createElementNS(SVG, 'use');
      use.setAttribute('href', '#' + node.id);
      svg.append(use);
      return svg;
    }
    const copy = node.cloneNode(false);
    for (const child of node.children) copy.appendChild(reference(child));
    return copy;
  }
  const sync = (): void => {
    paper.hidden = scenery.hidden;
    paper.className = scenery.className;
  };
  const draw = (): void => paper.replaceChildren(...Array.from(scenery.children, reference));
  sync();
  draw();
  new MutationObserver(sync).observe(scenery, { attributes: true, attributeFilter: ['hidden', 'class'] });
  // Only the local edition inserts its field after the character image decodes.
  const stage = scenery.querySelector('.stage');
  if (stage) new MutationObserver(draw).observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
}

/** Snow Miku's patisserie scenery: a fixed layer behind the page that fades in with the design. */
export async function mountScenery(shell: HTMLElement, random: Random = createSceneryRandom()): Promise<Scenery> {
  const edition: Edition = document.documentElement.dataset.edition === 'local' ? 'local' : 'public';
  const [, sweets] = await Promise.all([loadStyles(), edition === 'local' ? loadSweets() : Promise.resolve([])]);
  const shapes = [...PUBLIC_SHAPES, ...sweets];
  const balloons = new CardBalloons(shapes, random);

  // The public edition scatters its field at once; the local one waits to read her outline first.
  const scenery = layer('scenery',
    layer('dots', build(dotsArt('sm-'))),
    edition === 'local' ? stage(shapes, random) : field(shapes, 'public', random),
    layer('band', build(bandArt('sm-'))),
    layer('awning', build(awningArt())));
  scenery.setAttribute('aria-hidden', 'true');
  scenery.hidden = true;
  shell.prepend(scenery);

  let hideTimer = 0;
  return {
    show() {
      window.clearTimeout(hideTimer);
      scenery.hidden = false;
      // A frame at opacity 0 first, so the fade runs from nothing.
      requestAnimationFrame(() => requestAnimationFrame(() => scenery.classList.add('visible')));
    },
    hide() {
      scenery.classList.remove('visible');
      hideTimer = window.setTimeout(() => { scenery.hidden = true; }, reducedMotion() ? 0 : 420);
    },
    decorate(root) {
      const edges = root.querySelector<HTMLElement>('.kao-edges');
      if (edges && !edges.querySelector(':scope > .scenery')) linkWallpaper(scenery, edges);
      for (const host of root.querySelectorAll<HTMLElement>('.editor:has(> .editor-card), .result-dock')) balloons.tie(host);
      for (const host of root.querySelectorAll<HTMLElement>('.group:has(> .group-heading)')) balloons.tie(host);
    },
  };
}
