import assert from 'node:assert/strict';
import test from 'node:test';
import { convertText, fillMask } from '../src/art/textArt.js';
import { textMask } from '../src/art/textMask.js';
import { initial, sets } from '../src/art/controls.js';
import { characterSet, convert, type ArtSettings } from '../src/art/engine.js';
import { densityLookup } from '../src/art/processing.js';
import { family, plainText } from '../src/art/output.js';

test('source and drawing font defaults are independent, with explicit local family validation', () => {
  const v = initial();
  assert.deepEqual([v.face,v.weight,v.font,v.wrap,v.height],['system',550,'mono',12,24]);
  v.name = 'Menlo';
  v.faceName = 'PingFang SC';
  v.weight = 450;
  assert.equal(family('local',v.name),'"Menlo", monospace');
  assert.equal(family('local',v.faceName),'"PingFang SC", monospace');
  assert.equal(family('local','url(https://invalid.example)'),null);
});

const art: ArtSettings = {
  ...initial(), rows:1, columns:2, font:'monospace', characters:'█. ', color:false, background:'dark',
};
const text = { font:null, height:14, style:'solid' as const, weight:500, gap:1, wrap:0, color:'#123456' };
const signal = new AbortController().signal;

test('both sources enforce the same character limits after exclusions and deduplication',async () => {
  const invalid = { ...art, characters:'é', extra:'é ', exclude:' ' };
  const excessive = { ...art, characters:Array.from({length:513},(_,i)=>String.fromCodePoint(0x4e00+i)).join('') };
  for (const generate of [
    (settings:ArtSettings) => convert({} as HTMLCanvasElement,settings,signal),
    (settings:ArtSettings) => convertText('A',settings,text,signal),
  ]) {
    await assert.rejects(generate(invalid),/^ArtError: few$/);
    await assert.rejects(generate(excessive),/^ArtError: many$/);
  }
});

test('the lightest and heaviest cells use measured density even with no space in the set', () => {
  const mask = {columns:4, rows:1, coverage:Float32Array.of(0,.2,.5,1)};
  const lookup = densityLookup([12,7,4,2])!;
  assert.deepEqual([...fillMask(mask,false,lookup)],[3,2,1,0]);
  assert.deepEqual([...fillMask(mask,true,lookup)],[0,0,1,3]);
});

test('pixel lettering keeps dots in a two-tone set and grades edges in a larger set',async () => {
  const mask = await textMask('A!',text,1,signal);
  const two = fillMask(mask,false,densityLookup([0,1])!);
  assert.deepEqual([...two],[...mask.coverage]);
  const graded = fillMask(mask,false,densityLookup([0,.25,.5,.75,1])!);
  assert.ok(new Set(graded).size >= 3);
  assert.ok(graded.every((v,i)=>Boolean(v)===Boolean(mask.coverage[i])));
});

test('image and text share measured glyphs, dimensions, exports and blank exclusion',async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'document');
  function context() {
    let glyph = '';
    return {
      clearRect(){}, setTransform(){}, resetTransform(){}, drawImage(){},
      measureText(){return {width:16,actualBoundingBoxLeft:8,actualBoundingBoxRight:8,
        actualBoundingBoxAscent:12,actualBoundingBoxDescent:12};},
      fillText(value:string){glyph=value;},
      getImageData(_x:number,_y:number,w:number,h:number){
        if (!glyph) return {data:Uint8ClampedArray.of(0,0,0,255,255,255,255,255)};
        const data = new Uint8ClampedArray(w*h*4);
        for (let i=3;i<data.length;i+=4) data[i] = glyph===' ' ? 0 : glyph==='.' ? 20 : 255;
        return {data};
      },
    };
  }
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:context})}});
  try {
    for (const exclude of ['',' ']) {
      const settings = {...art, font:'Shared palette test', extra:'█x', exclude:exclude+'x'};
      const image = await convert({width:2,height:1} as HTMLCanvasElement,settings,signal);
      const banner = await convertText('A',settings,text,signal);
      assert.deepEqual(image.glyphs,banner.glyphs);
      assert.deepEqual([image.cellWidth,image.cellHeight],[banner.cellWidth,banner.cellHeight]);
      const lightest = exclude ? '.' : ' ';
      assert.equal(plainText(image),lightest+'█');
      assert.equal(plainText(banner).split('\n')[0],lightest+'███'+lightest);
    }
    const flat = {...art, font:'Shared palette test', characters:'AB'};
    await assert.rejects(convertText('A',flat,text,signal),/^ArtError: flat$/);
    await assert.rejects(convert({width:2,height:1} as HTMLCanvasElement,flat,signal),/^ArtError: flat$/);
  } finally {
    if (previous) Object.defineProperty(globalThis,'document',previous);
    else Reflect.deleteProperty(globalThis,'document');
  }
});

test('shared presets contain distinct printable glyphs and explicit background space', () => {
  for (const [key, preset] of Object.entries(sets)) {
    if (key === 'custom') continue;
    assert.ok(/^[ 　]/.test(preset),key);
    assert.equal(characterSet(preset,'','').join(''),preset,key);
  }
  assert.equal(sets.solidBlocks,' █');
  assert.equal(sets.fineBlocks,' ▁▂▃▄▅▆▇█▏▎▍▌▋▊▉');
  assert.ok(sets.boxDrawing.includes('┼') && sets.boxDrawing.includes('╬'));
  assert.ok(sets.geometric.includes('◆'));
});
