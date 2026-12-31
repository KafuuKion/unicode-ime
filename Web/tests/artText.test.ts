import assert from 'node:assert/strict';
import test from 'node:test';
import { fillMask, textGlyphs } from '../src/art/textArt.js';
import { textMask } from '../src/art/textMask.js';
import { initial } from '../src/art/controls.js';
import { family } from '../src/art/output.js';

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

test('single and cyclic fills keep whole glyphs, duplicate letters, and exclusion precedence', () => {
  const pool = {characters:' HELL O',extra:' ☺️X',exclude:'X'};
  assert.deepEqual(textGlyphs(pool,{fill:'single',ink:'👩🏽‍💻x'}),['👩🏽‍💻']);
  assert.deepEqual(textGlyphs(pool,{fill:'cycle',ink:''}),['H','E','L','L','O','☺️']);
  assert.deepEqual(textGlyphs(pool,{fill:'random',ink:''}),['H','E','L','O','☺️']);
  assert.deepEqual(textGlyphs({...pool,characters:'é'+'é',extra:''},{fill:'cycle',ink:''}),['é','é']);
  assert.deepEqual(textGlyphs({...pool,exclude:pool.characters+pool.extra},{fill:'density',ink:''}),[]);
});

test('a cycle consumes characters only for source strokes, including inverted fill', () => {
  const mask = {columns:4, rows:2, coverage:Float32Array.of(1,0,1,1,0,1,1,0)};
  const fill = (inverse:boolean) => [...fillMask(mask,'cycle',0,inverse,[2,3],[1,2,2])];
  assert.deepEqual(fill(false),[1,0,2,2,0,1,2,0]);
  assert.deepEqual(fill(true),[0,1,0,0,2,0,0,2]);
  assert.deepEqual([...fillMask(mask,'single',0,false,[2],[1])],[1,0,1,1,0,1,1,0]);
});

test('random preview keeps a stable seed until explicit reshuffle', () => {
  const mask = {columns:32, rows:1, coverage:new Float32Array(32).fill(1)};
  const draw = (seed:number) => fillMask(mask,'random',seed,false,[4,2,3],[1,2,3]);
  assert.deepEqual(draw(1),draw(1));
  assert.ok(draw(1).every(i=>i>=1 && i<=3));
  assert.ok(draw(2).some((value,i)=>value!==draw(1)[i]));
});

test('density uses measured ink rather than input order and supports pixel edges', async () => {
  const density = [10,5,2];
  const mask = {columns:4, rows:1, coverage:Float32Array.of(0,.2,.5,1)};
  assert.deepEqual([...fillMask(mask,'density',0,false,density,[])],[0,3,2,1]);
  const dots = await textMask('A',{font:null,weight:700,wrap:12,height:18,gap:1,style:'solid'},1,new AbortController().signal);
  const art = fillMask(dots,'density',0,false,[1,2,3,4],[]);
  assert.ok(new Set(art).size>=3);
  assert.ok(art.every((v,i)=>Boolean(v)===Boolean(dots.coverage[i])));
});
