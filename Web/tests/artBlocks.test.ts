import test from 'node:test';
import assert from 'node:assert/strict';
import { blockDensity, blockIndex, blockSets, gridIndex, gridRows, reverseBlock } from '../src/art/blocks.js';
import { mapPixels } from '../src/art/processing.js';
import { initial } from '../src/art/controls.js';
import { htmlDocument, plainText, svgDocument } from '../src/art/output.js';
import { convertText } from '../src/art/textArt.js';

test('horizontal and vertical bars have all nine exact coverage levels',()=>{
  for (const bars of [blockSets.horizontal,blockSets.vertical])
    Array.from(bars).forEach((glyph,n)=> assert.equal(blockDensity(glyph) ?? 0,n/8));
});

test('all grid patterns preserve position, area, complements and a stable tie break',()=>{
  for (const [n,set] of [blockSets.quarters,blockSets.sixths,blockSets.eighths].entries()) {
    const bits=4+n*2, glyphs=Array.from(set);
    assert.equal(gridRows(glyphs),bits/2);
    assert.equal(new Set(glyphs).size,glyphs.length);
    assert.ok(Array.from(blockSets.fineBlocks).every(g=>glyphs.includes(g)));
    for (const [index,glyph] of glyphs.entries()) {
      const reverse = glyphs[reverseBlock(n+2,index)]!;
      assert.ok(Math.abs((blockDensity(glyph)??0)+(blockDensity(reverse)??0)-1)<1e-8);
    }
    assert.equal(gridRows(glyphs.slice(1)),0);
    for (const [i,glyph] of glyphs.slice(0,1<<bits).entries()) {
      const samples=Array.from({length:bits},(_,k)=>i>>k&1);
      assert.equal(gridIndex(samples),i);
      assert.equal(blockIndex(Float32Array.from(samples),n+2),i);
      assert.equal(gridIndex(samples,true),(1<<bits)-1-i);
      assert.ok(Math.abs((blockDensity(glyph) ?? 0)-samples.reduce((a,b)=>a+b)/bits)<1e-8);
    }
    assert.equal(gridIndex(Array(bits).fill(.5)),(1<<(bits/2))-1);
  }
});

const settings={...initial(),font:'mono',characters:blockSets.quarters,background:'dark' as const};
test('a 2x2 image with opposite diagonals retains direction and ink color',async()=>{
  const pixels=Uint8ClampedArray.from([1,0,0,1,0,1,1,0].flatMap(v=>[255*v,0,0,255]));
  const {indices,colors}=await mapPixels(pixels,2,1,{...settings,gamma:1,contrast:0,exposure:3},new Uint16Array(),new AbortController().signal,2);
  assert.deepEqual([...indices],[9,6]);
  assert.equal(colors?.[0],255);
});

test('classic text with extended grids retains blank cells, inversion and geometry on export',async()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  const ctx={measureText:()=>({width:16,actualBoundingBoxLeft:0,actualBoundingBoxRight:0,actualBoundingBoxAscent:0,actualBoundingBoxDescent:0}),
    clearRect(){},setTransform(){},resetTransform(){},fillText(){},getImageData:()=>({data:new Uint8ClampedArray()})};
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}});
  try {
    for (const characters of [blockSets.quarters,blockSets.sixths,blockSets.eighths]) {
      const art=await convertText('A',{...settings,characters,invert:true},
        {font:null,height:7,weight:500,gap:1,wrap:0,style:'solid',color:'#ffffff'},new AbortController().signal);
      assert.equal(plainText(art).split('\n')[0],'█   █');
      assert.ok(htmlDocument(art).includes('<use href="#b'));
      assert.ok(svgDocument(art).includes('shape-rendering="crispEdges"'));
    }
  } finally {
    if (previous) Object.defineProperty(globalThis,'document',previous);
    else Reflect.deleteProperty(globalThis,'document');
  }
});

test('automatic and precision sets use both directions and keep flat regions consistent',()=>{
  for (const [i,set] of [blockSets.fineBlocks,blockSets.quarters,blockSets.sixths,blockSets.eighths].entries()) {
    const glyphs=Array.from(set), mode=i+1, size=Math.max(2,mode)*2;
    assert.equal(gridRows(glyphs),mode);
    const pick=(f:(k:number)=>number)=>glyphs[blockIndex(Float32Array.from({length:size},(_,k)=>f(k)),mode)];
    assert.equal(pick(k=>k%2===0?1:0),'▌');
    assert.equal(pick(k=>Math.min(1,Math.max(0,Math.floor(k/2)+1-size/4))),'▄');
    assert.equal(pick(()=>.125),'▁');
    assert.equal(pick(()=>.875),'▇');
  }
});
