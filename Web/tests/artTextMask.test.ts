import test from 'node:test';
import assert from 'node:assert/strict';
import { textMask, type MaskOptions } from '../src/art/textMask.js';

const defaults: MaskOptions = {font:null, weight:500, style:'solid', height:18, gap:1, wrap:0};
const render = (text:string, prefs:Partial<MaskOptions>={}, aspect=1) =>
  textMask(text, {...defaults, ...prefs}, aspect, new AbortController().signal);

test('all 95 printable ASCII glyphs retain their original 5 × 7 grid', async () => {
  const ascii = Array.from({length:95}, (_,i) => String.fromCharCode(i+32)).join('');
  const all = await render(ascii,{wrap:48});
  assert.deepEqual([all.columns,all.rows],[287,15]);
  assert.ok(all.coverage.every(n => n===0 || n===1));
  const a = await render('A');
  assert.equal([...a.coverage].join(''),'01110100011000111111100011000110001');
  assert.ok((await render('a')).coverage.some((n,i) => n !== a.coverage[i]));
});

test('outline preserves both contours of a counter and original dimensions', async () => {
  const {columns,rows,coverage} = await render('O',{style:'outline'});
  assert.deepEqual([columns,rows],[15,21]);
  const line = (y:number) => [...coverage.slice(y*columns,(y+1)*columns)].join('');
  assert.equal(line(0),'000111111111000');
  assert.equal(line(1),'000100000001000');
  assert.equal(line(9),'101000000000101');
});

test('wrapping preserves blank lines and left aligns short rows without trailing gaps', async () => {
  const auto = await render('ABC',{wrap:2,gap:2});
  assert.deepEqual(auto, await render('AB\r\nC',{gap:2}));
  assert.deepEqual([auto.columns,auto.rows],[12,15]);
  assert.ok(auto.coverage.slice(7*12,8*12).every(c => !c));
  assert.equal((await render('AB\n\nC')).rows,23);
  assert.equal((await render('A\u2028B')).rows,15);
  assert.equal((await render('AB',{gap:0})).columns,10);
});

test('size guards reject overflow, invalid options and cancellation without truncation',async () => {
  const full = await render('A'.repeat(64),{gap:0});
  assert.equal(full.columns,320);
  await assert.rejects(render('A'.repeat(65),{gap:0}),/RangeError/);
  const wrapped = await render('A'.repeat(65),{gap:0,wrap:65});
  assert.deepEqual([wrapped.columns,wrapped.rows],[320,15]);
  assert.equal(wrapped.coverage.slice(8*320,8*320+5).join(''),'01110');
  await assert.rejects(render('\n'.repeat(30)),/RangeError/);
  await assert.rejects(render(''),/RangeError/);
  await assert.rejects(render('A',{font:'serif',height:65}),/RangeError/);
  await assert.rejects(render('A',{gap:-1}),/RangeError/);
  await assert.rejects(render('A',{},Infinity),/RangeError/);
  const cancel = new AbortController();
  cancel.abort();
  await assert.rejects(textMask('A',defaults,1,cancel.signal),/AbortError/);
});

test('canvas receives complete graphemes and the requested source family and weight',async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'document');
  const seen:string[] = [];
  const ctx = {
    font:'',
    measureText() { return { width:50,actualBoundingBoxLeft:0,actualBoundingBoxRight:50,
      actualBoundingBoxAscent:80,actualBoundingBoxDescent:20 }; },
    clearRect() {}, setTransform() {}, resetTransform() {},
    fillText(glyph:string) { seen.push(glyph); },
    getImageData(_x:number,_y:number,w:number,h:number) {
      const data = new Uint8ClampedArray(w*h*4);
      for (let i=3;i<data.length;i+=4) data[i] = 128;
      return {data};
    },
  };
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}});
  try {
    const font = '"Example", serif';
    const custom = await render('Aé👩🏽‍💻中A',{font,weight:750,height:16,wrap:3},2);
    assert.deepEqual(seen,['A','é','👩🏽‍💻','中']);
    assert.equal(ctx.font,'750 100px "Example", serif');
    assert.deepEqual([custom.columns,custom.rows],[50,33]);
    assert.ok(Math.abs(custom.coverage[0]! - 128/255) < 1e-6);
    assert.ok(custom.coverage.every(c => c>=0 && c<=1));
    const outlined = await render('A',{font,height:16,style:'outline'});
    assert.deepEqual([outlined.columns,outlined.rows],[8,16]);
    assert.ok(outlined.coverage[0]! > 0);
    assert.equal(outlined.coverage[9],0);
    const mixed = await render('A甲');
    assert.deepEqual([mixed.columns,mixed.rows],[18,14]);
  } finally {
    if (previous) Object.defineProperty(globalThis,'document',previous);
    else Reflect.deleteProperty(globalThis,'document');
  }
});

test('wrap limits follow the actual grid capacity, manual lines and source length',async () => {
  const layout = async (text:string, wrap:number, gap=1) => {
    let result;
    await textMask(text, {...defaults,wrap,gap}, 1, new AbortController().signal, info=>{ result = info; });
    return result;
  };
  assert.deepEqual(await layout('ABCD',12),{min:1,max:4,counts:[4],widthLimited:false});
  assert.deepEqual(await layout('ABCD',2),{min:1,max:4,counts:[2,2],widthLimited:false});
  assert.deepEqual(await layout('A\n\nBCD',0),{min:1,max:3,counts:[1,0,3],widthLimited:false});
  assert.deepEqual(await layout('A'.repeat(65),100,0),{min:3,max:64,counts:[64,1],widthLimited:true});
  assert.deepEqual(await layout('A'.repeat(65),20,0),{min:3,max:64,counts:[20,20,20,5],widthLimited:true});
  const constrained = await render('A'.repeat(65),{wrap:1,gap:0});
  assert.deepEqual([constrained.rows,constrained.columns],[175,15]);
  assert.deepEqual(constrained,await render('A'.repeat(65),{wrap:3,gap:0}));
  assert.deepEqual(await layout('A'.repeat(65),100,5),{min:3,max:32,counts:[32,32,1],widthLimited:true});
});
