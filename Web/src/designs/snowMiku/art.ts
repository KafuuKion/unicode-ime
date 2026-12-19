// Snow Miku's patisserie artwork as plain data, free of the DOM so tests can hold it to the skin it comes from.
// Balloons follow the skin's canonical 1.6.5 front assets and ornaments its wallpaper decoration. Only the three
// conventional balloon shapes are original to that project, so only they ship publicly; the sweet-shaped
// balloons adapt third-party artwork and arrive from a file that exists only in the local edition.

/** An SVG element, its attributes in the order the skin writes them. */
export interface ArtNode {
  readonly tag: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly children: readonly ArtNode[];
}

export function node(tag: string, attrs: Readonly<Record<string, string | number>>, ...children: ArtNode[]): ArtNode {
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(attrs)) values[name] = String(value);
  return { tag, attrs: values, children };
}

const escape = (value: string): string => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Serialises a node as the skin's SVG files do: attributes in order, empty elements self-closed. */
export function markup(art: ArtNode): string {
  const attrs = Object.entries(art.attrs).map(([name, value]) => ` ${name}="${escape(value)}"`).join('');
  return art.children.length ? `<${art.tag}${attrs}>${art.children.map(markup).join('')}</${art.tag}>` : `<${art.tag}${attrs}/>`;
}

export type Tone = 'ice' | 'rose' | 'cream';
export const TONES: readonly Tone[] = ['ice', 'rose', 'cream'];
/** Card balloons keep one palette in both themes. */
export const CARD_TONES: Readonly<Record<Tone, string>> = { ice: '#BBDDE3', rose: '#E6BBCD', cream: '#E3D9C6' };
export const CARD_LINE = '#90AFB5';

/** The wallpaper's light and dark values; the scenery mixes each pair by the live theme. */
export const PALETTE = {
  pink: ['#EFB4C5', '#B77692'],
  ice: ['#B9E3E4', '#59848C'],
  gold: ['#DFBD87', '#C5A477'],
  cream: ['#FFFDF5', '#443949'],
  'balloon-ice': ['#6FAEBC', '#BBDDE3'],
  'balloon-rose': ['#C88FA8', '#E6BBCD'],
  'balloon-cream': ['#C4B18F', '#E3D9C6'],
  'balloon-line': ['#5F8D96', '#D0E1E3'],
} as const satisfies Record<string, readonly [string, string]>;
export const OPACITY = {
  balloons: [.88, .64], tabs: [.62, .24], gingham: [.24, .11], arch: [.58, .28], floor: [.14, .08],
} as const satisfies Record<string, readonly [number, number]>;

/** One balloon outline in the skin's drawing space, centred on (cx, cy). */
export interface BalloonShape {
  readonly id: string;
  readonly cx: number;
  readonly cy: number;
  /** The canonical front asset's magnification; most shapes fill the card at 2. */
  readonly scale: number;
  readonly body: string;
  /** Hollow sweets cut their holes with even-odd filling and keep their gloss inside the outline. */
  readonly evenodd: boolean;
  readonly curl: string | null;
  readonly highlight: string;
  readonly gleam: { readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number };
  readonly shade: string | null;
  readonly knot: string;
}

/** The conventional shapes, drawn for the skin itself and free to publish. */
export const PUBLIC_SHAPES: readonly BalloonShape[] = [
  {
    id: 'round', cx: 1710, cy: 505, scale: 2, evenodd: false, curl: null, shade: null,
    body: 'M1710 350C1638 350 1583 401 1580 471C1577 542 1620 598 1662 644C1681 666 1692 683 1710 683C1728 683 1739 666 1758 644C1800 598 1843 542 1840 471C1837 401 1782 350 1710 350Z',
    highlight: 'M1599 461Q1605 398 1660 376',
    gleam: { cx: 1677, cy: 368, rx: 12, ry: 6 },
    knot: 'M1706 683C1708 688 1708 692 1705 696L1701 703Q1710 700 1719 703L1715 696C1712 692 1712 688 1714 683Z',
  },
  {
    id: 'heart', cx: 2050, cy: 645, scale: 2, evenodd: false, curl: null, shade: null,
    body: 'M2050 763C2042 763 2032 753 2020 744C1986 721 1910 683 1903 611C1896 548 1935 514 1981 520C2014 523 2038 543 2050 565C2062 543 2086 523 2119 520C2165 514 2204 548 2197 611C2190 683 2114 721 2080 744C2068 753 2058 763 2050 763Z',
    highlight: 'M1926 589C1926 552 1954 536 1981 542',
    gleam: { cx: 1955, cy: 541, rx: 10, ry: 5 },
    knot: 'M2046 763C2048 768 2048 772 2045 776L2041 783Q2050 780 2059 783L2055 776C2052 772 2052 768 2054 763Z',
  },
  {
    id: 'bunny', cx: 2480, cy: 565, scale: 2, evenodd: false, curl: null,
    body: 'M2398 507C2380 450 2383 369 2410 357C2444 340 2462 451 2458 483C2472 478 2488 478 2502 483C2498 451 2516 340 2550 357C2577 369 2580 450 2562 507C2590 527 2599 563 2590 597C2580 638 2540 659 2520 670Q2480 692 2440 670C2420 659 2380 638 2370 597C2361 563 2370 527 2398 507Z',
    highlight: 'M2404 458Q2391 394 2410 374M2524 458Q2511 394 2530 374M2388 552Q2390 529 2408 521',
    gleam: { cx: 2410, cy: 386, rx: 5, ry: 12 },
    shade: 'M2564 607C2554 627 2537 642 2516 651',
    knot: 'M2475 684C2477 686 2477 688 2475 690L2471 694Q2480 692 2489 694L2485 690C2483 688 2483 686 2485 684Z',
  },
];

/** How a balloon is coloured: literal values for card images, or the live scenery's custom properties. */
export interface BalloonPaint {
  readonly tone: string;
  readonly line: string;
}
export const cardPaint = (tone: Tone): BalloonPaint => ({ tone: CARD_TONES[tone], line: CARD_LINE });
export const themedPaint = (tone: Tone): BalloonPaint => ({ tone: `var(--sm-balloon-${tone})`, line: 'var(--sm-balloon-line)' });

function defs(shape: BalloonShape, paint: BalloonPaint, id: string): ArtNode {
  const stop = (offset: string | null, color: string, opacity: string): ArtNode =>
    node('stop', offset === null ? { 'stop-color': color, 'stop-opacity': opacity } : { offset, 'stop-color': color, 'stop-opacity': opacity });
  const parts = [
    node('radialGradient', { id: `body${id}`, cx: '34%', cy: '25%', r: '78%' },
      stop(null, '#FFFFFF', '.12'), stop('.28', paint.tone, '.035'), stop('.73', paint.tone, '.13'), stop('1', paint.tone, '.39')),
    node('linearGradient', { id: `rim${id}`, x1: 0, y1: 0, x2: 1, y2: 1 },
      stop(null, '#FFFFFF', '.48'), stop('.45', paint.tone, '.23'), stop('1', paint.tone, '.7')),
  ];
  if (shape.evenodd) parts.push(node('clipPath', { id: `clip${id}` }, node('path', { d: shape.body, 'clip-rule': 'evenodd' })));
  return node('defs', {}, ...parts);
}

/** The membrane, its gloss (held inside a hollow outline), and the knot. */
function figure(shape: BalloonShape, paint: BalloonPaint, id: string): ArtNode[] {
  const gloss: ArtNode[] = [];
  if (shape.curl) gloss.push(node('path', { d: shape.curl, fill: 'none', stroke: '#647C80', 'stroke-opacity': '0.06', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  gloss.push(
    node('path', { d: shape.highlight, fill: 'none', stroke: '#FFFFFF', 'stroke-opacity': '.42', 'stroke-width': '4.5', 'stroke-linecap': 'round' }),
    node('ellipse', { cx: shape.gleam.cx, cy: shape.gleam.cy, rx: shape.gleam.rx, ry: shape.gleam.ry, fill: '#FFFFFF', 'fill-opacity': '.32' }));
  if (shape.shade) gloss.push(node('path', { d: shape.shade, fill: 'none', stroke: paint.tone, 'stroke-opacity': '.36', 'stroke-width': 3, 'stroke-linecap': 'round' }));
  return [
    node('path', { d: shape.body, 'fill-rule': shape.evenodd ? 'evenodd' : 'nonzero', fill: `url(#body${id})`, stroke: `url(#rim${id})`, 'stroke-width': '3.5' }),
    ...(shape.evenodd ? [node('g', { 'clip-path': `url(#clip${id})` }, ...gloss)] : gloss),
    node('path', { d: shape.knot, fill: paint.tone, 'fill-opacity': '.35', stroke: paint.line, 'stroke-opacity': '.2', 'stroke-width': '1.5' }),
  ];
}

/** The skin's canonical 1000×1400 front asset: one translucent copy, magnified about its centre. */
export function cardBalloon(shape: BalloonShape, tone: Tone): string {
  const paint = cardPaint(tone);
  return markup(node('svg', { xmlns: 'http://www.w3.org/2000/svg', width: 1000, height: 1400 },
    defs(shape, paint, '0'),
    node('g', { transform: `translate(500 500) scale(${shape.scale}) translate(${-shape.cx} ${-shape.cy})`, opacity: '0.88' },
      node('g', { transform: `translate(0 0) rotate(0 ${shape.cx} ${shape.cy})` }, ...figure(shape, paint, '0')))));
}

/** A wallpaper balloon: three coincident copies under one opacity, the skin's layering for visibility. */
export function balloonLayers(shape: BalloonShape, paint: BalloonPaint, id: string, transform: string, opacity: string): ArtNode[] {
  const copy = (): ArtNode => node('g', { transform }, ...figure(shape, paint, id));
  return [defs(shape, paint, id), node('g', { opacity }, copy(), copy(), copy())];
}

/** The farthest drawn point from the shape's centre, so a square frame holds it at any tilt. */
export function reach(shape: BalloonShape): number {
  let far = 0;
  for (const d of [shape.body, shape.knot]) {
    const values = (d.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    for (let i = 0; i + 1 < values.length; i += 2) far = Math.max(far, Math.hypot((values[i] ?? 0) - shape.cx, (values[i + 1] ?? 0) - shape.cy));
  }
  return Math.ceil(far + 4);
}

const PATH = /^[MLCQZ0-9 .-]+$/;
const isPath = (value: unknown): value is string => typeof value === 'string' && value.length < 4000 && PATH.test(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isOptionalPath = (value: unknown): value is string | null => value === null || isPath(value);

/** Validates the local edition's sweet shapes; anything malformed is dropped rather than drawn. */
export function parseShapes(data: unknown): BalloonShape[] {
  const list = typeof data === 'object' && data !== null ? (data as { shapes?: unknown }).shapes : null;
  if (!Array.isArray(list)) return [];
  const shapes: BalloonShape[] = [];
  for (const item of list as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const v = item as Record<string, unknown>;
    const gleam = typeof v.gleam === 'object' && v.gleam !== null ? v.gleam as Record<string, unknown> : null;
    const { id, cx, cy, scale, body, curl, highlight, shade, knot } = v;
    if (typeof id !== 'string' || !/^[a-z][a-z-]{0,23}$/.test(id) || PUBLIC_SHAPES.some(shape => shape.id === id) || shapes.some(shape => shape.id === id)) continue;
    if (!isNumber(cx) || !isNumber(cy) || !isNumber(scale) || scale <= 0 || !isPath(body) || !isPath(highlight) || !isPath(knot)) continue;
    if (!isOptionalPath(curl) || !isOptionalPath(shade) || !gleam) continue;
    const { cx: gx, cy: gy, rx, ry } = gleam;
    if (!isNumber(gx) || !isNumber(gy) || !isNumber(rx) || !isNumber(ry)) continue;
    shapes.push({ id, cx, cy, scale, body, evenodd: true, curl, highlight, gleam: { cx: gx, cy: gy, rx, ry }, shade, knot });
  }
  return shapes;
}

/** The wallpaper's ornament inks, mixed per theme like the balloons. */
export type Ink = 'pink' | 'ice' | 'gold';
export const themedInk = (ink: Ink): string => `var(--sm-${ink})`;

export type Ornament =
  | { readonly kind: 'snowflake'; readonly scale: number; readonly ink: Ink; readonly opacity: number }
  | { readonly kind: 'sparkle'; readonly radius: number; readonly ink: Ink }
  | { readonly kind: 'heart'; readonly scale: number; readonly ink: Ink }
  | { readonly kind: 'notes'; readonly scale: number; readonly angle: number; readonly ink: Ink }
  | { readonly kind: 'confetti'; readonly angle: number; readonly ink: Ink }
  | { readonly kind: 'dot'; readonly radius: number; readonly ink: Ink };
const flake = (scale: number, ink: Ink, opacity: number): Ornament => ({ kind: 'snowflake', scale, ink, opacity });
const sparkle = (radius: number, ink: Ink): Ornament => ({ kind: 'sparkle', radius, ink });
const heart = (scale: number): Ornament => ({ kind: 'heart', scale, ink: 'pink' });
const notes = (scale: number, ink: Ink): Ornament => ({ kind: 'notes', scale, angle: -13, ink });
const confetti = (angle: number, ink: Ink): Ornament => ({ kind: 'confetti', angle, ink });
const dot = (radius: number): Ornament => ({ kind: 'dot', radius, ink: 'ice' });

const FLAKE = 'M0 -27V27M-8 -18L0 -10L8 -18M-8 18L0 10L8 18';
const HEART = 'M0 8C-23 -8 -16 -22 -5 -18C-1 -17 0 -14 0 -14C0 -14 1 -17 5 -18C16 -22 23 -8 0 8Z';
// A continuous outline keeps the stems joined to the noteheads even at small, rotated sizes.
const NOTES = 'M6 -21Q6 -24 9 -24.75L38 -32Q43 -33.25 43 -28V12C43 18 36 22 29 22C23 22 19 19 19 15C19 9 26 5 33 5Q34.6 5 36 5.4V-18L13 -12.25V20C13 26 6 30 -1 30C-7 30 -11 27 -11 23C-11 17 -4 13 3 13Q4.6 13 6 13.4Z';
const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Draws an ornament at (x, y) of the skin's decoration space, as the wallpaper does. */
export function ornament(o: Ornament, x: number, y: number, ink: (ink: Ink) => string = themedInk): ArtNode {
  switch (o.kind) {
    case 'snowflake':
      return node('g', { transform: `translate(${x} ${y}) scale(${o.scale})`, stroke: ink(o.ink), 'stroke-width': 3, 'stroke-linecap': 'round', opacity: o.opacity, fill: 'none' },
        ...[0, 60, 120].map(angle => node('g', { transform: `rotate(${angle})` }, node('path', { d: FLAKE }))));
    case 'sparkle': {
      const r = o.radius, k = r / 5, p = (dx: number, dy: number): string => `${round2(x + dx)} ${round2(y + dy)}`;
      return node('path', { d: `M${p(0, -r)}Q${p(k, -k)} ${p(r, 0)}Q${p(k, k)} ${p(0, r)}Q${p(-k, k)} ${p(-r, 0)}Q${p(-k, -k)} ${p(0, -r)}Z`, fill: ink(o.ink) });
    }
    case 'heart':
      return node('path', { d: HEART, transform: `translate(${x} ${y}) scale(${o.scale})`, fill: ink(o.ink) });
    case 'notes':
      return node('path', { d: NOTES, transform: `translate(${x} ${y}) rotate(${o.angle}) scale(${o.scale})`, fill: ink(o.ink) });
    case 'confetti':
      return node('rect', { x, y, width: 27, height: 7, rx: '3.5', fill: ink(o.ink), transform: `rotate(${o.angle} ${x} ${y})`, opacity: '.7' });
    case 'dot':
      return node('circle', { cx: x, cy: y, r: o.radius, fill: ink(o.ink), opacity: '.45' });
  }
}

/** Half the side of a square that holds the ornament, in decoration units about its anchor. */
export function ornamentExtent(o: Ornament): number {
  switch (o.kind) {
    case 'snowflake': return Math.ceil(29 * o.scale);
    case 'sparkle': case 'dot': return Math.ceil(o.radius);
    case 'heart': return Math.ceil(23 * o.scale);
    case 'notes': return Math.ceil(56 * o.scale);
    case 'confetti': return 29;
  }
}

/** The wallpaper canvas is 3840×2160; its decoration is drawn 1.2× from x 384, its balloons at half their 7680 size. */
export const DECOR = 'translate(384 0) scale(1.2)';
/** The canvas's right-hand 1800 units, where the character stands in her arch. */
export const STAGE = { x: 2040, width: 1800, height: 2160 } as const;
/** The character layer's box on the canvas. */
export const CHARACTER = { x: 2505, y: 310, width: 1251.5, height: 1620 } as const;
/** The character's box as fractions of the stage, for the picture laid over the stage art. */
export const characterBox = (): { left: number; top: number; width: number; height: number } => ({
  left: (CHARACTER.x - STAGE.x) / STAGE.width, top: CHARACTER.y / STAGE.height,
  width: CHARACTER.width / STAGE.width, height: CHARACTER.height / STAGE.height,
});

/** Something drawn at a point of the decoration space. */
export interface Placed { readonly x: number; readonly y: number; readonly ornament: Ornament }
const at = (ornament: Ornament, x: number, y: number): Placed => ({ x, y, ornament });

/** The wallpaper's ornaments about the arch, where the skin draws them. */
export const STAGE_ORNAMENTS: readonly Placed[] = [
  at(flake(63 / 40, 'ice', .75), 1698, 430), at(flake(46 / 40, 'pink', .72), 2746, 286),
  at(flake(56 / 40, 'pink', .56), 1740, 1510), at(flake(55 / 40, 'ice', .65), 2700, 1150),
  at(sparkle(15, 'gold'), 1790, 271), at(sparkle(18, 'gold'), 2770, 1380), at(sparkle(11, 'pink'), 1590, 670), at(sparkle(11, 'gold'), 2640, 172),
  at(heart(1.05), 1700, 975), at(heart(.85), 2645, 620), at(notes(.82, 'gold'), 1760, 1180), at(notes(.62, 'ice'), 2710, 895),
  at(confetti(31, 'pink'), 1410, 194), at(confetti(-20, 'ice'), 2720, 495), at(confetti(30, 'pink'), 1690, 1220),
  at(confetti(-30, 'ice'), 2700, 1520), at(confetti(12, 'pink'), 2520, 1660), at(confetti(20, 'pink'), 1510, 1530),
  at(dot(7), 1598, 1320), at(dot(4), 1670, 1350), at(dot(5), 2680, 1455), at(dot(5), 1800, 698),
];

/** The arch the character stands in: its glass, dotted inner line, crown arc and floor shadow. */
export function arch(ink: (ink: Ink) => string = themedInk, cream = 'var(--sm-cream)', archOpacity = 'var(--sm-arch)', floorOpacity = 'var(--sm-floor)'): ArtNode[] {
  return [
    node('rect', { x: 1818, y: 174, width: 885, height: 1434, rx: 442, fill: cream, 'fill-opacity': archOpacity, stroke: ink('pink'), 'stroke-opacity': '.30', 'stroke-width': 3 }),
    node('rect', { x: 1840, y: 196, width: 841, height: 1390, rx: 420, fill: 'none', stroke: ink('gold'), 'stroke-width': 2, 'stroke-dasharray': '3 11', 'stroke-opacity': '.55' }),
    node('path', { d: 'M1980 332Q2255 205 2530 332', fill: 'none', stroke: ink('ice'), 'stroke-width': 3, opacity: '.24' }),
    node('ellipse', { cx: 2300, cy: 1583, rx: 370, ry: 40, fill: ink('pink'), opacity: floorOpacity }),
  ];
}

/** Numbers in [0, 1). The scenery draws fresh ones each time it mounts, so every launch scatters anew; tests seed them. */
export type Random = () => number;
const between = (random: Random, low: number, high: number): number => low + random() * (high - low);
function pick<T>(random: Random, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new RangeError('Nothing to pick from');
  return item;
}
function shuffle<T>(random: Random, items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}
const isConventional = (shape: BalloonShape): boolean => PUBLIC_SHAPES.some(other => other.id === shape.id);

/** How large a balloon floats: the conventional shapes at their drawn size, the sweets about 118 canvas units
 *  across, as the skin's wallpaper sizes them. */
export function floatScale(shape: BalloonShape): number {
  return isConventional(shape) ? 1 : round2(118 / reach(shape));
}

/** The character's outline on a coarse grid over her box, read from her picture's alpha. */
export interface Outline { readonly columns: number; readonly rows: number; readonly cells: readonly boolean[] }
export const OUTLINE_COLUMNS = 48;
export const OUTLINE_ROWS = Math.round(OUTLINE_COLUMNS * CHARACTER.height / CHARACTER.width);

/** Marks the cells where the picture, drawn at the grid's size, is more than faintly opaque; `rgba` is its pixels. */
export function outlineFrom(rgba: ArrayLike<number>, columns = OUTLINE_COLUMNS, rows = OUTLINE_ROWS): Outline {
  return { columns, rows, cells: Array.from({ length: columns * rows }, (_, i) => (rgba[i * 4 + 3] ?? 0) > 40) };
}

/** Whether a disc about canvas point (x, y) would cover any of the outline. */
export function covers(outline: Outline, x: number, y: number, radius: number): boolean {
  const width = CHARACTER.width / outline.columns, height = CHARACTER.height / outline.rows;
  const first = (value: number, origin: number, size: number): number => Math.max(0, Math.floor((value - radius - origin) / size));
  const last = (value: number, origin: number, size: number, count: number): number => Math.min(count - 1, Math.floor((value + radius - origin) / size));
  for (let row = first(y, CHARACTER.y, height); row <= last(y, CHARACTER.y, height, outline.rows); row++) {
    for (let column = first(x, CHARACTER.x, width); column <= last(x, CHARACTER.x, width, outline.columns); column++) {
      if (!outline.cells[row * outline.columns + column]) continue;
      // The cell's nearest point to the disc's centre.
      const nx = Math.min(Math.max(x, CHARACTER.x + column * width), CHARACTER.x + (column + 1) * width);
      const ny = Math.min(Math.max(y, CHARACTER.y + row * height), CHARACTER.y + (row + 1) * height);
      if (Math.hypot(nx - x, ny - y) < radius) return true;
    }
  }
  return false;
}

/** A rectangle of the canvas, in its units. */
export interface Region { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

/** Where an edition scatters its balloons and ornaments: the whole window, behind the page as much as beside it,
 *  between the awning and the bottom band. The scenery is anchored at the canvas's bottom-right corner, so a wider
 *  window shows more of the canvas's left and, in the local edition, a narrow one shows more above it. These reach
 *  far enough for a 21:9 window; a sprite's whole frame stays inside one of them. */
export const REGIONS: Readonly<Record<'public' | 'local', readonly Region[]>> = {
  public: [{ left: -1400, top: 170, right: 3840, bottom: 1900 }],
  // The local stage shrinks to fit a window narrower than she is, which uncovers the canvas above its top edge.
  local: [{ left: -1400, top: 170, right: 3840, bottom: 1900 }, { left: 2420, top: -1150, right: 3840, bottom: 1900 }],
};

/** The box the regions span, which the field's frame covers. */
export function fieldBox(regions: readonly Region[]): Region {
  return {
    left: Math.min(...regions.map(region => region.left)), top: Math.min(...regions.map(region => region.top)),
    right: Math.max(...regions.map(region => region.right)), bottom: Math.max(...regions.map(region => region.bottom)),
  };
}

/** A balloon or ornament scattered on the field. */
export type SpriteArt =
  | { readonly kind: 'balloon'; readonly shape: string; readonly tone: Tone; readonly scale: number; readonly angle: number }
  | { readonly kind: 'ornament'; readonly ornament: Ornament };
/** A kept sprite: its art and its centre on the canvas. */
export interface Sprite { readonly art: SpriteArt; readonly x: number; readonly y: number }

const INKS: readonly Ink[] = ['pink', 'ice', 'gold'];
function randomOrnament(random: Random): Ornament {
  const roll = random();
  if (roll < .3) return confetti(Math.round(between(random, -35, 35)), pick(random, ['pink', 'ice'] as const));
  if (roll < .52) return sparkle(Math.round(between(random, 9, 16)), pick(random, ['gold', 'pink'] as const));
  if (roll < .66) return heart(round2(between(random, .75, 1)));
  if (roll < .8) return dot(Math.round(between(random, 4, 7)));
  if (roll < .92) return flake(round2(between(random, 1, 1.5)), pick(random, INKS), round2(between(random, .36, .65)));
  return notes(round2(between(random, .55, .8)), pick(random, ['gold', 'ice'] as const));
}

/** Every pairing a round of balloons draws from: each conventional shape in each tone, each sweet once in a random
 *  tone, so the sweets season the field rather than fill it. */
function balloonDeck(shapes: readonly BalloonShape[], random: Random): { shape: BalloonShape; tone: Tone }[] {
  return shapes.flatMap(shape => isConventional(shape) ? TONES.map(tone => ({ shape, tone })) : [{ shape, tone: pick(random, TONES) }]);
}

/** Half the side of the square frame that holds a sprite at any tilt, and how far its drawing reaches from the
 *  centre, both in canvas units: a balloon's body fills about seven tenths of its frame's half-side. */
export function spriteFrame(art: SpriteArt, shapes: ReadonlyMap<string, BalloonShape>): { half: number; radius: number } | null {
  // Ornaments are drawn at the decoration's 1.2×, balloons at half their 7680-space size.
  if (art.kind === 'ornament') return { half: ornamentExtent(art.ornament) * 1.2, radius: ornamentExtent(art.ornament) * 1.2 };
  const shape = shapes.get(art.shape);
  if (!shape) return null;
  const half = reach(shape) * art.scale * .5;
  return { half, radius: half * .7 };
}

/** The arch's ornaments as discs on the canvas, which the field's sprites keep clear of. */
export const stageOrnamentDiscs = (): { x: number; y: number; r: number }[] =>
  STAGE_ORNAMENTS.map(({ ornament: o, x, y }) => ({ x: 384 + x * 1.2, y: y * 1.2, r: ornamentExtent(o) * 1.2 }));

/** What a local field keeps clear of: the arch's ornaments and the character's outline. */
export interface Avoid { readonly ornaments: boolean; readonly outline: Outline | null }

/** Balloons cover about 4% of the field; ornaments come one to 200,000 square units. */
export const DENSITY = { balloons: .04, ornamentArea: 200_000 } as const;
/** Balloons keep 48 units clear of one another; anything else may come within 16. */
export const GAP = { balloons: 48, other: 16 } as const;

const inside = (region: Region, x: number, y: number, half: number): boolean =>
  x - half >= region.left && x + half <= region.right && y - half >= region.top && y + half <= region.bottom;
/** The regions' area, without counting where they overlap twice. Two regions at most, as REGIONS has. */
export function fieldArea(regions: readonly Region[]): number {
  const area = (r: Region): number => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);
  const [a, b] = regions;
  if (!a) return 0;
  if (!b) return area(a);
  const overlap = { left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) };
  return area(a) + area(b) - (overlap.right > overlap.left && overlap.bottom > overlap.top ? area(overlap) : 0);
}

/** Scatters a field afresh: balloons a round of the deck at a time, then ornaments, each at a random spot whose
 *  frame fits one of the regions, clear of those kept before it and of whatever `avoid` names. The count follows
 *  the field's area, never the window's, so a launch's field never changes until the next one. */
export function scatter(shapes: readonly BalloonShape[], regions: readonly Region[], random: Random, avoid: Avoid = { ornaments: false, outline: null }): Sprite[] {
  const byId = new Map(shapes.map(shape => [shape.id, shape]));
  const box = fieldBox(regions), area = fieldArea(regions);
  const discs = avoid.ornaments ? stageOrnamentDiscs() : [];
  const kept: (Sprite & { readonly radius: number })[] = [];
  const place = (art: SpriteArt): boolean => {
    const frame = spriteFrame(art, byId);
    if (!frame) return false;
    const balloon = art.kind === 'balloon';
    for (let attempt = 0; attempt < 30; attempt++) {
      const x = Math.round(between(random, box.left, box.right)), y = Math.round(between(random, box.top, box.bottom));
      if (!regions.some(region => inside(region, x, y, frame.half))) continue;
      if (kept.some(other => Math.hypot(other.x - x, other.y - y) < other.radius + frame.radius + (balloon && other.art.kind === 'balloon' ? GAP.balloons : GAP.other))) continue;
      if (discs.some(other => Math.hypot(other.x - x, other.y - y) < other.r + frame.radius * (balloon ? .5 : 1))) continue;
      // A balloon may tuck a little behind her edge; an ornament keeps clear of it.
      if (avoid.outline && covers(avoid.outline, x, y, frame.radius * (balloon ? .85 : 1))) continue;
      kept.push({ art, x, y, radius: frame.radius });
      return true;
    }
    return false;
  };
  const deck = balloonDeck(shapes, random);
  let covered = 0;
  // Bounded rounds, so a deck that never fits still ends.
  for (let round = 0; round < 40 && deck.length && covered < area * DENSITY.balloons; round++) {
    for (const { shape, tone } of shuffle(random, deck)) {
      if (covered >= area * DENSITY.balloons) break;
      const art: SpriteArt = { kind: 'balloon', shape: shape.id, tone, scale: round2(floatScale(shape) * between(random, .85, 1.12)), angle: Math.round(between(random, -16, 16)) };
      if (place(art)) covered += Math.PI * (kept.at(-1)?.radius ?? 0) ** 2;
    }
  }
  const ornaments = Math.floor(area / DENSITY.ornamentArea);
  for (let tries = 0, placed = 0; placed < ornaments && tries < ornaments * 3; tries++) if (place({ kind: 'ornament', ornament: randomOrnament(random) })) placed++;
  return kept.map(({ art, x, y }) => ({ art, x, y }));
}

/** A sprite's art at its spot on the canvas: a balloon tilted and scaled about its own centre, or an ornament at
 *  the decoration's 1.2×. */
export function spriteArt(sprite: Sprite, shapes: ReadonlyMap<string, BalloonShape>, id: string): ArtNode[] {
  const { art, x, y } = sprite;
  if (art.kind === 'ornament') return [node('g', { transform: `translate(${x} ${y}) scale(1.2)` }, ornament(art.ornament, 0, 0))];
  const shape = shapes.get(art.shape);
  if (!shape) return [];
  const transform = `translate(${x} ${y}) scale(${round2(art.scale * .5)}) rotate(${art.angle}) translate(${-shape.cx} ${-shape.cy})`;
  return balloonLayers(shape, themedPaint(art.tone), id, transform, 'var(--sm-balloons)');
}

/** Every pairing the card balloons draw from. */
export function cardPool(shapes: readonly BalloonShape[]): { shape: BalloonShape; tone: Tone }[] {
  return shapes.flatMap(shape => TONES.map(tone => ({ shape, tone })));
}

/** The local stage: the arch and its ornaments in decoration space, on the canvas's right-hand part. */
export function stageArt(): ArtNode {
  return node('svg', { viewBox: `${STAGE.x} 0 ${STAGE.width} ${STAGE.height}`, preserveAspectRatio: 'xMaxYMax meet' },
    node('g', { transform: DECOR }, ...arch(), ...STAGE_ORNAMENTS.map(({ ornament: o, x, y }) => ornament(o, x, y))));
}

/** The field's frame on the canvas: from the regions' top-left to the canvas's bottom-right corner, where the
 *  scenery anchors it, so its sprites sit at the same canvas units as the stage. */
export function fieldFrame(regions: readonly Region[]): { left: number; top: number; width: number; height: number } {
  const box = fieldBox(regions);
  return { left: box.left, top: box.top, width: 3840 - box.left, height: STAGE.height - box.top };
}

/** The field's sprites in one drawing, each with definitions of its own. */
export function fieldArt(sprites: readonly Sprite[], shapes: ReadonlyMap<string, BalloonShape>, regions: readonly Region[], prefix: string): ArtNode {
  const { left, top, width, height } = fieldFrame(regions);
  return node('svg', { viewBox: `${left} ${top} ${width} ${height}`, preserveAspectRatio: 'xMaxYMax meet' },
    ...sprites.flatMap((sprite, index) => spriteArt(sprite, shapes, `${prefix}${index}`)));
}

/** The dotted paper under everything, cropped from the top-left like the canvas. */
export function dotsArt(prefix: string): ArtNode {
  return node('svg', { viewBox: '0 0 3840 2160', preserveAspectRatio: 'xMinYMin slice' },
    node('defs', {}, node('pattern', { id: `${prefix}dots`, width: 78, height: 78, patternUnits: 'userSpaceOnUse' },
      node('circle', { cx: 20, cy: 20, r: '1.9', fill: themedInk('pink'), opacity: '.18' }))),
    node('rect', { width: 7680, height: 7680, fill: `url(#${prefix}dots)` }));
}

/** Where the bottom band begins on the 3840×2160 canvas. The web edition has no sidebar, so unlike the wallpaper it
 *  keeps no gingham column at the leading edge: the awning and the band run the full width over plain dotted paper. */
export const BAND_TOP = 1968;

/** The awning of scalloped tabs and its stitched seam along the top. */
export function awningArt(): ArtNode {
  const tabs = (odd: boolean): ArtNode => node('g', { fill: odd ? themedInk('ice') : 'var(--sm-cream)', opacity: 'var(--sm-tabs)' },
    ...Array.from({ length: 51 }, (_, i) => i).filter(i => i % 2 === (odd ? 1 : 0)).map(i => node('path', { d: `M${(i - 5) * 64} 0h64v51a32 32 0 0 1 -64 0Z` })));
  return node('svg', { viewBox: '0 0 3840 120', preserveAspectRatio: 'xMinYMin slice' },
    node('g', { transform: DECOR }, tabs(false), tabs(true),
      node('path', { d: 'M-320 92H2880', stroke: themedInk('pink'), 'stroke-width': 2, 'stroke-dasharray': '5 9', opacity: '.3' })));
}

/** The gingham band along the bottom, anchored there so it holds at any aspect. */
export function bandArt(prefix: string): ArtNode {
  return node('svg', { viewBox: `0 ${BAND_TOP} 3840 ${STAGE.height - BAND_TOP}`, preserveAspectRatio: 'xMinYMax slice' },
    node('defs', {}, gingham(`${prefix}band`)),
    node('g', { transform: DECOR },
      node('rect', { x: -320, y: 1690, width: 3200, height: 110, fill: `url(#${prefix}band)` })));
}

const gingham = (id: string): ArtNode => node('pattern', { id, width: 64, height: 64, patternUnits: 'userSpaceOnUse' },
  node('path', { d: 'M0 0h32v64H0ZM0 0h64v32H0Z', fill: themedInk('pink'), opacity: 'var(--sm-gingham)' }));
