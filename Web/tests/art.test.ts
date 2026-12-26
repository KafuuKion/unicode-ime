import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BAND_TOP, CHARACTER, DECOR, DENSITY, GAP, OPACITY, OUTLINE_COLUMNS, OUTLINE_ROWS, PALETTE, PUBLIC_SHAPES, REGIONS, STAGE, TONES,
  awningArt, balloonLayers, bandArt, cardBalloon, cardPool, characterBox, covers, fieldArea, fieldArt, fieldBox, fieldFrame, floatScale,
  markup, ornament, outlineFrom, parseShapes, reach, scatter, spriteArt, spriteFrame, stageArt, stageOrnamentDiscs, themedPaint,
  type ArtNode, type BalloonShape, type Outline, type Random, type Region, type Sprite,
} from '../src/designs/snowMiku/art.js';
import { createSceneryRandom, mountScenery } from '../src/designs/snowMiku/scenery.js';
import { messages } from '../src/localization.js';
import { AppModel } from '../src/state/model.js';
import { CodecsView, StylesView, TransformationsView, type CatalogHost } from '../src/ui/catalog.js';

// A seeded mulberry32, standing in for the fresh randomness each launch draws.
const seeded=(seed:number):Random=>()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/2**32;};
const SEEDS=[1,2,3,5,8,13,21,34];

test('scenery randomness consumes every sample once and reuses its buffer across batches', () => {
  const batches: Uint32Array[] = [];
  const random = createSceneryRandom(values => {
    batches.push(values);
    values.fill(batches.length);
    values[0] = 0;
    if (batches.length === 1) values[values.length - 1] = 0xffffffff;
  });
  const scale = 2 ** 32;
  assert.equal(batches.length, 0);
  assert.equal(random(), 0);
  const [first] = batches;
  assert.ok(first && first.length > 1);
  for (let i = 1; i < first.length - 1; i++) assert.equal(random(), 1 / scale);
  assert.equal(random(), 1 - 1 / scale);
  assert.equal(batches.length, 1);
  assert.equal(random(), 0);
  assert.equal(random(), 2 / scale);
  assert.equal(batches.length, 2);
  assert.equal(batches[1], first);
});

/** The DOM operations that mounting and decorating the public scene use in this test. */
class ElementFixture extends EventTarget {
  readonly children: ElementFixture[] = [];
  readonly attributes = new Map<string, string>();
  readonly style = { backgroundImage: '', setProperty() {} };
  readonly classList = {
    add: (...names: string[]) => { this.className = [this.className, ...names].filter(Boolean).join(' '); },
    contains: (name: string) => this.className.split(' ').includes(name),
  };
  readonly dataset = {};
  textContent = '';
  hidden = false;

  constructor(readonly tag: string, public className = '') { super(); }

  append(...nodes: ElementFixture[]): void {
    this.children.push(...nodes);
    if (this.tag === 'head') for (const node of nodes) node.dispatchEvent(new Event('load'));
  }
  prepend(...nodes: ElementFixture[]): void { this.children.unshift(...nodes); }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }

  private matches(selector: string): boolean {
    const [host = '', child] = selector.trim().split(':has(> .');
    return this.classList.contains(host.slice(1))
      && (!child || this.children.some(node => node.classList.contains(child.slice(0, -1))));
  }
  querySelectorAll(selector: string): ElementFixture[] {
    if (selector.startsWith(':scope > ')) return this.children.filter(node => node.matches(selector.slice(9)));
    const alternatives = selector.split(',');
    return this.children.flatMap(node => [
      ...(alternatives.some(part => node.matches(part)) ? [node] : []), ...node.querySelectorAll(selector),
    ]);
  }
  querySelector(selector: string): ElementFixture | null { return this.querySelectorAll(selector)[0] ?? null; }
}

test('scenery puts one leading balloon beside each heading through catalog reattachment', async () => {
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: (tag: string) => new ElementFixture(tag),
      createElementNS: (_namespace: string, tag: string) => new ElementFixture(tag),
      head: new ElementFixture('head'),
      documentElement: new ElementFixture('html'),
    },
  });
  try {
    const shell = new ElementFixture('main');
    const editor = new ElementFixture('section', 'editor');
    const editorCard = new ElementFixture('div', 'editor-card');
    editorCard.append(new ElementFixture('header', 'editor-head'));
    editor.append(editorCard);
    const catalog = new ElementFixture('div', 'catalog');
    const view = new TransformationsView({ text: messages('zh-Hans') } as CatalogHost).root;
    const transformationGroups = (view as unknown as ElementFixture).querySelectorAll('.group');
    const headings = transformationGroups.map(group => group.querySelector('.group-heading')?.textContent);
    assert.ok(headings.includes('字符交错') && !headings.includes('百分号编码'));
    const codecs = new CodecsView({ text: messages('zh-Hans'), model: new AppModel() } as CatalogHost).root;
    const styles = new StylesView({ text: messages('zh-Hans') } as CatalogHost).root;
    for (const section of [styles, view]) {
      const root = section as unknown as ElementFixture;
      const cards = root.querySelectorAll('.restore-card');
      assert.equal(cards.length, 1);
      assert.equal(cards[0], root.children[0]);
      assert.equal(cards[0]?.querySelector('.row-caption')?.textContent, '还原文本');
    }
    assert.equal((codecs as unknown as ElementFixture).querySelector('.restore-card'), null);
    const codecGroups = (codecs as unknown as ElementFixture).querySelectorAll('.group');
    assert.deepEqual(codecGroups.map(group => group.querySelector('.group-heading')?.textContent),
      ['Unicode转义', '文本编码转换', 'JSON字符串转义', 'Base64', 'IDN/Punycode', '英文六点盲文', '标签字符', 'URL百分号', 'Emoji藏字']);
    const result = new ElementFixture('section', 'result-dock');
    const untitled = new ElementFixture('section', 'group');
    catalog.append(view as unknown as ElementFixture, codecs as unknown as ElementFixture, untitled);
    shell.append(editor, catalog, result);

    const scenery = await mountScenery(shell as unknown as HTMLElement, seeded(1));
    scenery.decorate(shell as unknown as HTMLElement);
    const hosts = [editor, ...transformationGroups, ...codecGroups, result];
    const initialBalloons = hosts.map(host => host.querySelector(':scope > .card-balloon'));

    catalog.children.shift();
    catalog.prepend(view as unknown as ElementFixture);
    scenery.decorate(view);
    scenery.decorate(shell as unknown as HTMLElement);

    for (const [index, host] of hosts.entries()) {
      const balloons = host.querySelectorAll(':scope > .card-balloon');
      const [balloon] = balloons;
      assert.equal(balloons.length, 1);
      assert.equal(balloon, initialBalloons[index]);
      assert.ok(balloon);
      assert.ok(balloon.classList.contains('leading'));
      assert.equal(balloon.attributes.get('aria-hidden'), 'true');
      assert.ok(balloon.style.backgroundImage);
    }
    assert.equal(untitled.querySelector('.card-balloon'), null);
    assert.equal(editorCard.querySelector('.card-balloon'), null);
  } finally {
    if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

// SHA-256 of the skin's canonical 1.6.5 front assets, which the card balloons reproduce byte for byte.
const CANONICAL: Readonly<Record<string,string>> = {
  'round-ice':'0e6c9f705d13c58457801aaee351d2f3d7fee37b851929eec25085a720714b2f', 'round-rose':'1d7cb6ae68a027fd3b39c33630514c8b48055bb6db5a5638aa924162080e259a',
  'round-cream':'a8488774f87f74bd7a07592440551b2061ff5994d272b004594cbe826ebc900d', 'heart-ice':'b5783548b70233c13a70076ab615c1f1d58569d93998a5c3f305b9da7ae37664',
  'heart-rose':'3cbfda88a19d406a2bd5f28cc359ffb8a2e5f9acc73d945707c327ddbcb0b7a4', 'heart-cream':'eb6a870bfae6bb3071544043049865b9a890b356e3321f6833e8233b149c3460',
  'bunny-ice':'2853668f6a51d0787c3bd296c32fb181b2679b299cdf6b4ac77972e8d8213a14', 'bunny-rose':'9b50b4883ca1457458a44424984259c1b24c9f2e30ffd5b14888fc877da7d826',
  'bunny-cream':'4404060630d81d25133136ddefed74f7e514a55c7402767fea69cf1e3e00084e',
};
const sha256=async(text:string):Promise<string>=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(byte=>byte.toString(16).padStart(2,'0')).join('');

// A synthetic hollow balloon standing in for the local sweets, whose artwork may not be published or committed.
const RING={id:'ring',cx:1000,cy:500,scale:2.4,body:'M1000 380C1080 380 1120 440 1120 500C1120 560 1080 620 1000 620C920 620 880 560 880 500C880 440 920 380 1000 380ZM1000 450C970 450 950 470 950 500C950 530 970 550 1000 550C1030 550 1050 530 1050 500C1050 470 1030 450 1000 450Z',
  curl:'M940 430Q960 410 990 404',highlight:'M900 480Q904 430 950 402',gleam:{cx:930,cy:420,rx:8,ry:4},shade:null,
  knot:'M996 620C998 625 998 629 995 633L991 640Q1000 637 1009 640L1005 633C1002 629 1002 625 1004 620Z'};
const ring=():BalloonShape=>{const [shape]=parseShapes({shapes:[RING]});assert.ok(shape);return shape;};
const SWEETS=['treble','donut','notes','rabbit-cookie'];
const sweets=():BalloonShape[]=>parseShapes({shapes:SWEETS.map(id=>({...RING,id}))});
const byId=(shapes:readonly BalloonShape[]):Map<string,BalloonShape>=>new Map(shapes.map(shape=>[shape.id,shape]));

const walk=(art:ArtNode,visit:(art:ArtNode)=>void):void=>{visit(art);for(const child of art.children)walk(child,visit);};
const ids=(art:ArtNode):string[]=>{const found:string[]=[];walk(art,node=>{if(node.attrs.id!==undefined)found.push(node.attrs.id);});return found;};
const references=(art:ArtNode):string[]=>{const found:string[]=[];walk(art,node=>{for(const value of Object.values(node.attrs))for(const match of value.matchAll(/url\(#([^)]+)\)/g))found.push(match[1]??'');});return found;};

test('card balloons reproduce the skin\'s canonical front assets exactly',async()=>{
  assert.equal(cardPool(PUBLIC_SHAPES).length,Object.keys(CANONICAL).length);
  for(const {shape,tone} of cardPool(PUBLIC_SHAPES))assert.equal(await sha256(cardBalloon(shape,tone)),CANONICAL[`${shape.id}-${tone}`],`${shape.id}-${tone}`);
});

test('only the conventional balloons are built in, and the public edition never asks for a sweet',()=>{
  assert.deepEqual(PUBLIC_SHAPES.map(shape=>shape.id),['round','heart','bunny']);
  assert.ok(PUBLIC_SHAPES.every(shape=>!shape.evenodd));
  const publicIds=new Set(PUBLIC_SHAPES.map(shape=>shape.id));
  for(const seed of SEEDS)for(const sprite of scatter(PUBLIC_SHAPES,REGIONS.public,seeded(seed)))if(sprite.art.kind==='balloon')assert.ok(publicIds.has(sprite.art.shape),sprite.art.shape);
  // The conventional shapes float at their drawn size; a sweet about 118 canvas units across.
  assert.ok(PUBLIC_SHAPES.every(shape=>floatScale(shape)===1));
  assert.ok(Math.abs(reach(ring())*floatScale(ring())-118)<1);
});

test('the local sweets file is validated shape by shape, dropping anything malformed',()=>{
  const kept=parseShapes({shapes:[RING,{...RING,id:'round'},{...RING,id:'ring'},{...RING,id:'Bad'},{...RING,id:'x'.repeat(30)},
    {...RING,id:'scripted',body:'M0 0<script>'},{...RING,id:'linked',knot:'url(#x)'},{...RING,id:'flat',scale:0},{...RING,id:'far',cx:Infinity},
    {...RING,id:'glint',gleam:null},{...RING,id:'dim',gleam:{...RING.gleam,rx:'8'}},{...RING,id:'curly',curl:42},{...RING,id:'loose',shade:undefined},
    {...RING,id:'long',highlight:`M0 0${' L1 1'.repeat(1000)}`},null,'ring',7]});
  assert.deepEqual(kept.map(shape=>shape.id),['ring']);
  for(const value of [null,undefined,42,'shapes',[],{},{shapes:'ring'},{shapes:{0:RING}}])assert.deepEqual(parseShapes(value),[]);
  // Only the fields the artwork uses survive, and hollow outlines always fill even-odd.
  assert.deepEqual(parseShapes({shapes:[{...RING,evenodd:false,extra:'<svg>'}]}),[{...RING,evenodd:true}]);
});

test('wallpaper balloons stack three coincident copies under one opacity',()=>{
  const [shape]=PUBLIC_SHAPES;assert.ok(shape);
  const [defs,group,...rest]=balloonLayers(shape,themedPaint('rose'),'b7','rotate(8 1710 505)','var(--sm-balloons)');
  assert.ok(defs&&group);assert.equal(rest.length,0);
  assert.equal(defs.tag,'defs');assert.deepEqual(ids(defs),['bodyb7','rimb7']);
  assert.deepEqual(group.attrs,{opacity:'var(--sm-balloons)'});assert.equal(group.children.length,3);
  const [first]=group.children;assert.ok(first);
  assert.equal(first.attrs.transform,'rotate(8 1710 505)');
  assert.ok(group.children.every(copy=>markup(copy)===markup(first)));
  assert.ok(markup(group).includes('var(--sm-balloon-rose)')&&markup(group).includes('var(--sm-balloon-line)'));
});

test('hollow balloons cut their holes even-odd and keep the gloss inside the outline',()=>{
  const svg=cardBalloon(ring(),'ice');
  assert.ok(svg.includes(`<clipPath id="clip0"><path d="${RING.body}" clip-rule="evenodd"/></clipPath>`));
  assert.ok(svg.includes(`<path d="${RING.body}" fill-rule="evenodd" fill="url(#body0)"`));
  // The curl, highlight and gleam are clipped; the knot hangs below the outline, outside the clip.
  const clipped=svg.slice(svg.indexOf('<g clip-path="url(#clip0)">'));
  assert.ok(clipped.indexOf('#647C80')<clipped.indexOf('</g>')&&clipped.indexOf('<ellipse')<clipped.indexOf('</g>'));
  assert.ok(clipped.indexOf('fill-opacity=".35"')>clipped.indexOf('</g>'));
  for(const {shape,tone} of cardPool(PUBLIC_SHAPES))assert.ok(!cardBalloon(shape,tone).includes('clip'));
});

test('the field gives every balloon its own definitions and draws only the shapes it has',()=>{
  const all=[...PUBLIC_SHAPES,...sweets()];
  for(const seed of SEEDS){
    const sprites=scatter(all,REGIONS.local,seeded(seed));
    const balloons=sprites.filter(sprite=>sprite.art.kind==='balloon');
    const art=fieldArt(sprites,byId(all),REGIONS.local,'sm-field-');
    const defined=ids(art);
    assert.equal(new Set(defined).size,defined.length);
    assert.ok(references(art).every(id=>defined.includes(id)));
    assert.equal(defined.filter(id=>id.startsWith('bodysm-field-')).length,balloons.length);
    // Without the sweets file the balloons that need one are skipped.
    const bare=fieldArt(sprites,byId(PUBLIC_SHAPES),REGIONS.local,'sm-field-');
    assert.equal(ids(bare).filter(id=>id.startsWith('body')).length,balloons.filter(sprite=>sprite.art.kind==='balloon'&&!SWEETS.includes(sprite.art.shape)).length);
  }
  assert.equal(stageArt().attrs.viewBox,`${STAGE.x} 0 ${STAGE.width} ${STAGE.height}`);
  assert.ok(markup(stageArt()).includes('var(--sm-arch)')&&!markup(stageArt()).includes('bodysm'));
});

test('the field\'s frame ends at the canvas\'s bottom-right corner, as the stage\'s does, so their units line up',()=>{
  for(const regions of [REGIONS.public,REGIONS.local]){
    const box=fieldBox(regions),frame=fieldFrame(regions);
    assert.deepEqual(frame,{left:box.left,top:box.top,width:3840-box.left,height:STAGE.height-box.top});
    assert.equal(fieldArt([],byId(PUBLIC_SHAPES),regions,'p').attrs.viewBox,`${frame.left} ${frame.top} ${frame.width} ${frame.height}`);
    assert.ok(regions.every(region=>region.right<=3840&&region.bottom<=BAND_TOP&&region.top>=box.top&&region.left>=box.left));
    // Under the awning and above the band; the canvas's left is reached on a window up to 21:9.
    assert.ok(regions.every(region=>region.bottom<BAND_TOP)&&box.left<=3840-2160*21/9);
  }
  // Only the local stage, which shrinks in a narrow window, uncovers the canvas above its top edge.
  assert.equal(fieldBox(REGIONS.public).top,170);
  assert.ok(fieldBox(REGIONS.local).top<0);
  const [a,b]=REGIONS.local;assert.ok(a&&b);
  assert.equal(fieldArea(REGIONS.local),(a.right-a.left)*(a.bottom-a.top)+(b.right-b.left)*(a.top-b.top));
  assert.equal(fieldArea([]),0);
});

test('field sprites are framed and drawn about their spot, and skip shapes that are missing',()=>{
  const all=[...PUBLIC_SHAPES,...sweets()],shapes=byId(all);
  const sprites=scatter(all,REGIONS.local,seeded(7));
  assert.ok(sprites.some(sprite=>sprite.art.kind==='balloon')&&sprites.some(sprite=>sprite.art.kind==='ornament'));
  for(const sprite of sprites){
    const frame=spriteFrame(sprite.art,shapes);assert.ok(frame);
    assert.ok(frame.half>0&&frame.radius>0&&frame.radius<=frame.half);
    const drawn=spriteArt(sprite,shapes,'s');assert.ok(drawn.length>0);
    const transforms=drawn.flatMap(art=>{const found:string[]=[];walk(art,node=>{if(node.attrs.transform?.startsWith('translate('))found.push(node.attrs.transform);});return found;});
    assert.ok(transforms[0]?.startsWith(`translate(${sprite.x} ${sprite.y}) scale(`),transforms[0]);
    if(sprite.art.kind==='balloon'){
      const shape=shapes.get(sprite.art.shape);assert.ok(shape);
      // Halved from the 7680 space and tilted about the shape's own centre.
      assert.ok(transforms[0]?.endsWith(`rotate(${sprite.art.angle}) translate(${-shape.cx} ${-shape.cy})`));
      assert.equal(frame.half,reach(shape)*sprite.art.scale*.5);
    }
  }
  const donut=sprites.find(sprite=>sprite.art.kind==='balloon'&&sprite.art.shape==='donut');assert.ok(donut);
  assert.equal(spriteFrame(donut.art,byId(PUBLIC_SHAPES)),null);
  assert.deepEqual(spriteArt(donut,byId(PUBLIC_SHAPES),'s'),[]);
});

test('the scenery stylesheet mixes the palette and opacities the artwork documents',()=>{
  const css=readFileSync(new URL('../../src/designs/snowMiku/scenery.css',import.meta.url),'utf8');
  for(const [name,[light,dark]] of Object.entries(PALETTE))
    assert.ok(css.includes(`--sm-${name}: color-mix(in srgb, ${light.toLowerCase()}, ${dark.toLowerCase()} var(--d));`),name);
  const short=(value:number):string=>value.toFixed(2).replace(/^0/,'');
  for(const [name,[light,dark]] of Object.entries(OPACITY))
    assert.ok(css.includes(`--sm-${name}: calc(${short(light)} - ${short(light-dark)} * var(--dark));`),name);
});

test('the awning and the bottom band run the full width, with no sidebar column or wash beside them',()=>{
  const nodes=(art:ArtNode):ArtNode[]=>[art,...art.children.flatMap(nodes)];
  const [dx,scale]=(/translate\((\S+) 0\) scale\((\S+)\)/.exec(DECOR)??[]).slice(1).map(Number);
  assert.ok(dx!==undefined&&scale!==undefined);
  const canvas=(x:number):number=>dx+x*scale;
  const band=bandArt('sm-'),rects=nodes(band).filter(art=>art.tag==='rect');
  assert.equal(band.attrs.viewBox,`0 ${BAND_TOP} 3840 ${STAGE.height-BAND_TOP}`);
  assert.equal(rects.length,1);
  for(const rect of rects){
    const x=Number(rect.attrs.x),width=Number(rect.attrs.width);
    assert.ok(canvas(x)<=0&&canvas(x+width)>=3840);
  }
  // The awning's tabs alternate edge to edge, and its seam is the only stroke left.
  const tabs=nodes(awningArt()).filter(art=>art.tag==='path'&&art.attrs.d?.endsWith('Z')).map(art=>Number(/^M(\S+) /.exec(art.attrs.d??'')?.[1]));
  assert.ok(canvas(Math.min(...tabs))<=0&&canvas(Math.max(...tabs)+64)>=3840);
  assert.equal(nodes(awningArt()).filter(art=>art.attrs.stroke!==undefined).length,1);
  assert.ok(!markup(band).includes('stroke'));
  const css=readFileSync(new URL('../../src/designs/snowMiku/scenery.css',import.meta.url),'utf8');
  for(const rule of ['.wash','.column','.sidebar','gradient('])assert.ok(!css.includes(rule),rule);
});

test('music notes use one closed silhouette at each size without seams between heads and stems', () => {
  for (const scale of [.55, .8, .82]) {
    const notes = ornament({ kind: 'notes', ink: 'ice', scale, angle: -13 }, 20, 30);
    assert.equal(notes.tag, 'path');
    assert.equal(notes.attrs.transform, `translate(20 30) rotate(-13) scale(${scale})`);
    assert.equal(notes.attrs.fill, 'var(--sm-ice)');
    assert.ok(/^M[^MmZz]+Z$/.test(notes.attrs.d!));
  }
});

test('compact navigation centers the selection, labels and gear in both shelf heights', () => {
  const base = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
  const kaomoji = readFileSync(new URL('../../src/kaomoji/library.css', import.meta.url), 'utf8');
  assert.ok(/\.sections\s*\{[^}]*padding:\s*var\(--nav-inset\);/.test(base));
  assert.ok(/\.sections \.indicator\s*\{[^}]*inset:\s*var\(--nav-inset\) var\(--trailing\) var\(--nav-inset\) var\(--leading\);/.test(base));
  // Both the old 4px / 8px highlight and per-page bottom padding shifted the content upward.
  for (const css of [base, kaomoji]) {
    for (const [, rule] of css.matchAll(/(?:\.nav-item|\.settings-trigger|\.sections \.indicator)\s*\{([^}]*)\}/g)) {
      assert.ok(rule);
      assert.ok(!/(?:^|;)\s*(?:top|bottom|padding-(?:top|bottom|block-start|block-end))\s*:/.test(rule), rule);
      for (const [, padding] of rule.matchAll(/padding:\s*([^;]+);/g)) {
        const [top, , bottom = top] = padding!.split(/\s+/);
        assert.equal(top, bottom);
      }
    }
  }
});

test('continuous corners are opt-in at the CSS feature boundary and leave layout and glass intact', () => {
  const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
  const boundary = css.indexOf('@supports (corner-shape: superellipse(2)) and (corner-shape: superellipse(1.3))');
  assert.ok(boundary > 0);
  assert.ok(!css.slice(0, boundary).includes('corner-shape:'));
  const shapes = css.slice(boundary);
  assert.ok(/\.editor-card, \.list, \.result-dock, \.full-result[^{}]*\{\s*corner-shape: superellipse\(2\)/.test(shapes));
  assert.ok(shapes.includes('.result-dock, .full-result)::before,'));
  assert.ok(shapes.includes('::after { corner-shape: inherit; }'));
  assert.ok(!/(?:clip-path|mask|backdrop-filter|transform|padding|grid-template-columns):/.test(shapes));
});

test('navigation, capsule controls, switches and both native slider thumbs retain circular arcs', () => {
  const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
  const shapes = css.slice(css.indexOf('@supports (corner-shape:'));
  const pill = /([^{}]+)\{\s*corner-shape: round;\s*border-radius: 999px;/.exec(shapes)?.[1];
  const circle = /([^{}]+)\{\s*corner-shape: round;\s*border-radius: 50%;/.exec(shapes)?.[1];
  for (const item of ['.sections', '.indicator', '.settings-trigger', '.switch', '.slider', '.pill-button', '.action-button']) {
    assert.ok(pill?.includes(item), item);
  }
  for (const item of ['.icon-button', '.switch::after', '.update-badge']) assert.ok(circle?.includes(item), item);
  for (const thumb of ['-webkit-slider-thumb', '-moz-range-thumb']) {
    assert.ok(shapes.includes('::' + thumb + ' { corner-shape: round; border-radius: 50%; }'));
  }
  assert.ok(shapes.includes('nav.sections { border-radius: calc(var(--rail) / 2); }'));
});

test('the result tint meets the top of the dock even while typing on a narrow screen', () => {
  const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
  const compactDock = /\.app-shell\.keyboard-open \.result-dock\s*\{([^}]*)\}/.exec(css)?.[1];
  assert.ok(compactDock);
  assert.ok(!/padding(?:-block(?:-start)?|-top)?\s*:/.test(compactDock));
  const tint = /:is\(\.result-dock, \.full-result\)::before\s*\{([^}]*)\}/.exec(css)?.[1];
  assert.ok(tint?.includes('grid-area: 1 / 1 / 2 / -1'));
  assert.ok(tint?.includes('border-radius: inherit'));
});

test('the input and result tints cover only the title row and share its rounded edge', () => {
  const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
  const tint = /\.editor-card::before, :is\(\.result-dock, \.full-result\)::before\s*\{([^}]*)\}/.exec(css)?.[1];
  assert.ok(tint?.includes('grid-area: 1 / 1 / 2 / -1;'));
  assert.ok(tint?.includes('border-radius: inherit;'));
  assert.ok(tint?.includes('border-end-start-radius: 0;') && tint.includes('border-end-end-radius: 0;'));
  assert.ok(tint?.includes('var(--accent)'));
  assert.ok(/\.editor-head\s*\{[^}]*grid-area: 1 \/ 1 \/ 2 \/ -1;/.test(css));
});

test('the local character shrinks and fades together, by one measure and with no width threshold',()=>{
  const css=readFileSync(new URL('../../src/designs/snowMiku/scenery.css',import.meta.url),'utf8');
  // No media query restyles the stage: a threshold would switch her size or fade at one width.
  for(const block of css.match(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g)??[])assert.ok(!block.includes('.stage'),block);
  assert.ok(css.includes('--su: min(100lvh, 100vw * 2160 / 1419) / 2160;'));
  assert.ok(css.includes('--fit: min(1, tan(atan2(100vw * 2160 / 1419, 100lvh)));'));
  const rule=/\.scenery \.stage > svg, \.scenery \.stage > picture \{\s*opacity: (.+);\s*\}/.exec(css)?.[1];
  assert.equal(rule,'clamp(calc(.4 - .08 * var(--dark)), calc(1 - (1 - var(--fit)) * (.6 + .08 * var(--dark)) / .3), 1)');
  // The same formula: opaque while the width holds her, the compact fade from a phone's portrait ratio down.
  const opacity=(fit:number,dark:number):number=>Math.min(1,Math.max(.4-.08*dark,1-(1-fit)*(.6+.08*dark)/.3));
  for(const dark of [0,1]){
    assert.equal(opacity(1,dark),1);
    assert.ok(Math.abs(opacity(.7,dark)-(.4-.08*dark))<1e-9);
    assert.equal(opacity(.5,dark),.4-.08*dark);
    for(let fit=.5;fit<1;fit+=.01)assert.ok(opacity(fit,dark)<=opacity(fit+.01,dark)+1e-12);
  }
});

test('the character stands inside the stage, clear of its edges',()=>{
  const box=characterBox();
  assert.ok(box.left>0&&box.top>0&&box.left+box.width<1&&box.top+box.height<1);
  assert.ok(CHARACTER.x>STAGE.x&&CHARACTER.x+CHARACTER.width<STAGE.x+STAGE.width);
  assert.equal(TONES.length,3);
});

test('each launch scatters the field anew, and the same draws always scatter the same way',()=>{
  const all=[...PUBLIC_SHAPES,...sweets()];
  for(const regions of [REGIONS.public,REGIONS.local]){
    const spots=(seed:number):string=>JSON.stringify(scatter(all,regions,seeded(seed)));
    assert.equal(spots(1),spots(1));
    assert.equal(new Set(SEEDS.map(spots)).size,SEEDS.length);
  }
});

/** Checks a field: every frame inside a region, clear of those before it, the counts within the area's budget. */
const checkField=(sprites:readonly Sprite[],shapes:ReadonlyMap<string,BalloonShape>,regions:readonly Region[]):void=>{
  const area=fieldArea(regions);
  let covered=0,largest=0;
  sprites.forEach((sprite,i)=>{
    const frame=spriteFrame(sprite.art,shapes);assert.ok(frame);
    const {x,y}=sprite,balloon=sprite.art.kind==='balloon';
    assert.ok(Number.isInteger(x)&&Number.isInteger(y));
    assert.ok(regions.some(r=>x-frame.half>=r.left&&x+frame.half<=r.right&&y-frame.half>=r.top&&y+frame.half<=r.bottom),`${x} ${y}`);
    for(const other of sprites.slice(0,i)){
      const before=spriteFrame(other.art,shapes);assert.ok(before);
      const gap=balloon&&other.art.kind==='balloon'?GAP.balloons:GAP.other;
      assert.ok(Math.hypot(other.x-x,other.y-y)>=before.radius+frame.radius+gap-1e-9);
    }
    if(balloon){covered+=Math.PI*frame.radius**2;largest=Math.max(largest,Math.PI*frame.radius**2);}
  });
  // The last balloon is kept while the budget still had room, so it may overrun by at most itself.
  assert.ok(covered<area*DENSITY.balloons+largest);
  assert.ok(sprites.filter(sprite=>sprite.art.kind==='ornament').length<=Math.floor(area/DENSITY.ornamentArea));
};

test('field sprites stay whole inside the regions, clear of one another and within the area\'s budget',()=>{
  const all=[...PUBLIC_SHAPES,...sweets()],shapes=byId(all);
  for(const seed of SEEDS)for(const [regions,choice] of [[REGIONS.public,PUBLIC_SHAPES],[REGIONS.local,all]] as const){
    const sprites=scatter(choice,regions,seeded(seed));
    checkField(sprites,shapes,regions);
    // Balloons first, then ornaments; the budget is nearly met.
    const balloons=sprites.filter(sprite=>sprite.art.kind==='balloon');
    assert.ok(sprites.slice(0,balloons.length).every(sprite=>sprite.art.kind==='balloon'));
    assert.ok(balloons.length>=10&&sprites.length-balloons.length>=20,`${seed} ${balloons.length}`);
  }
  // A region too small for any frame keeps nothing, and a deck with nothing to draw ends.
  assert.deepEqual(scatter(all,[{left:0,top:0,right:20,bottom:20}],seeded(1)),[]);
  assert.ok(scatter([],REGIONS.public,seeded(1)).every(sprite=>sprite.art.kind==='ornament'));
});


/** A synthetic outline: the grid's middle third of columns, every row. */
const pillar=():Outline=>({columns:OUTLINE_COLUMNS,rows:OUTLINE_ROWS,cells:Array.from({length:OUTLINE_COLUMNS*OUTLINE_ROWS},(_,i)=>i%OUTLINE_COLUMNS>=16&&i%OUTLINE_COLUMNS<32)});

test('the outline is read from alpha and tested as discs against its cells',()=>{
  const rgba=new Uint8ClampedArray(OUTLINE_COLUMNS*OUTLINE_ROWS*4);
  for(let i=0;i<OUTLINE_COLUMNS*OUTLINE_ROWS;i++)rgba[i*4+3]=i%OUTLINE_COLUMNS>=16&&i%OUTLINE_COLUMNS<32?255:i%OUTLINE_COLUMNS===8?40:0;
  assert.deepEqual(outlineFrom(rgba),pillar());
  const outline=pillar(),cell=CHARACTER.width/OUTLINE_COLUMNS,middle=CHARACTER.y+CHARACTER.height/2;
  const left=CHARACTER.x+16*cell,right=CHARACTER.x+32*cell;
  assert.ok(covers(outline,left+cell/2,middle,1));
  assert.ok(covers(outline,left-20,middle,21)&&!covers(outline,left-20,middle,19));
  assert.ok(covers(outline,right+20,middle,21)&&!covers(outline,right+20,middle,19));
  // Faint columns, and anything off the character's box, are clear.
  assert.ok(!covers(outline,CHARACTER.x+8.5*cell,middle,cell/3));
  assert.ok(!covers(outline,CHARACTER.x-400,middle,300)&&!covers(outline,left+cell,CHARACTER.y-200,150));
});

test('the local field keeps clear of her outline and the arch\'s ornaments, and seasons itself with each sweet',()=>{
  const all=[...PUBLIC_SHAPES,...sweets()],shapes=byId(all),outline=pillar(),discs=stageOrnamentDiscs();
  for(const seed of SEEDS){
    const sprites=scatter(all,REGIONS.local,seeded(seed),{ornaments:true,outline});
    checkField(sprites,shapes,REGIONS.local);
    for(const sprite of sprites){
      const frame=spriteFrame(sprite.art,shapes);assert.ok(frame);
      const balloon=sprite.art.kind==='balloon';
      // A balloon may tuck a little behind her edge; an ornament keeps clear of it.
      assert.ok(!covers(outline,sprite.x,sprite.y,frame.radius*(balloon?.85:1)));
      assert.ok(discs.every(disc=>Math.hypot(disc.x-sprite.x,disc.y-sprite.y)>=disc.r+frame.radius*(balloon?.5:1)));
    }
    // Every round of the deck holds each sweet once beside nine conventional pairings.
    const balloons=sprites.flatMap(sprite=>sprite.art.kind==='balloon'?[sprite.art.shape]:[]);
    for(const id of SWEETS)assert.ok(balloons.includes(id),`${seed} ${id}`);
    assert.ok(balloons.filter(id=>SWEETS.includes(id)).length<balloons.length/2);
  }
  // The arch's ornaments sit on the canvas where the stage draws them: 1.2× from x 384.
  const [first]=discs;assert.ok(first);
  assert.deepEqual({x:first.x,y:first.y},{x:384+1698*1.2,y:430*1.2});
  // The public edition has no stage, so its field reaches where she would stand.
  assert.ok(SEEDS.some(seed=>scatter(PUBLIC_SHAPES,REGIONS.public,seeded(seed)).some(sprite=>covers(outline,sprite.x,sprite.y,1))));
});
