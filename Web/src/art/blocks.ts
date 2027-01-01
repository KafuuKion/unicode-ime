// Bits run left to right, then top to bottom. Unicode reuses earlier block
// elements for masks skipped in the sextant and octant ranges.
function mosaic(size: number, first: number, existing: Record<number,string>): string[] {
  return Array.from({length:1 << size}, (_, i) => existing[i] ?? String.fromCodePoint(first++));
}
const grids = [
  Array.from(' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█'),
  mosaic(6,0x1fb00,{0:' ',21:'▌',42:'▐',63:'█'}),
  mosaic(8,0x1cd00,{
    0:' ',1:'\u{1cea8}',2:'\u{1ceab}',3:'\u{1fb82}',5:'▘',10:'▝',15:'▀',20:'\u{1fbe6}',40:'\u{1fbe7}',
    63:'\u{1fb85}',64:'\u{1cea3}',80:'▖',85:'▌',90:'▞',95:'▛',128:'\u{1cea0}',160:'▗',165:'▚',
    170:'▐',175:'▜',192:'▂',240:'▄',245:'▙',250:'▟',252:'▆',255:'█',
  }),
];
const horizontal = ' ▁▂▃▄▅▆▇█', vertical = ' ▏▎▍▌▋▊▉█';
const mixed = Array.from(new Set(horizontal + vertical));
const palettes = [mixed,...grids.map(grid=>Array.from(new Set([...grid,...mixed])))];
export const blockSets = {
  horizontal, vertical, fineBlocks:mixed.join(''),
  quarters:palettes[1]!.join(''), sixths:palettes[2]!.join(''), eighths:palettes[3]!.join(''),
};
type Rect = [number,number,number,number];
const shapes = new Map<string,Rect[]>();
for (let n=1;n<=8;n++) {
  shapes.set(horizontal[n]!, [[0,1-n/8,1,1]]);
  shapes.set(vertical[n]!, [[0,0,n/8,1]]);
}
for (const [i,grid] of grids.entries()) {
  const rows = i+2;
  grid.forEach((glyph,mask) => {
    if (!mask || shapes.has(glyph)) return;
    const rects: Rect[] = [];
    for (let y=0;y<rows;y++) {
      const row = mask >> (2*y) & 3;
      if (row) rects.push([row===2 ? .5 : 0,y/rows,row===1 ? .5 : 1,(y+1)/rows]);
    }
    shapes.set(glyph,rects);
  });
}
export const blockShape = (glyph:string) => shapes.get(glyph);
export function blockDensity(glyph:string) {
  return blockShape(glyph)?.reduce((sum,[x,y,r,b])=>sum+(r-x)*(b-y),0);
}

// Only complete grids use spatial sampling. Edits to the palette retain the
// ordinary nearest-density path, including all added and excluded characters.
export function gridRows(glyphs:string[]) {
  const i = palettes.findIndex(grid=>grid.length===glyphs.length && grid.every((glyph,j)=>glyph===glyphs[j]));
  return i+1;
}

// Keep average density and put the ink on the strongest subcells. A stable
// row-major tie break keeps flat areas regular at every level.
export function gridIndex(samples:ArrayLike<number>, invert=false):number {
  let sum=0;
  const order = Array.from({length:samples.length},(_,i)=>i);
  for (const v of order) sum += samples[v]!;
  order.sort((a,b)=>samples[b]!-samples[a]!);
  let mask=0;
  for (let i=0;i<Math.round(sum);i++) mask |= 1 << order[i]!;
  return invert ? (1 << samples.length)-1-mask : mask;
}

// Mode 1 uses a 2×2 sample to choose bar orientation. In modes 2–4 the
// first 2^(2*rows) glyphs are masks, followed only by genuinely new bars.
export const sampleRows = (mode:number) => mode === 1 ? 2 : mode;
export const fullIndex = (mode:number) => mode === 1 ? 8 : (1<<(2*mode))-1;
const choices = palettes.map((glyphs,i) => {
  const rows=sampleRows(i+1);
  const bars=[horizontal,vertical].map(ramp=>Array.from(ramp,(glyph,n)=>({
    index:glyphs.indexOf(glyph),
    weights:Array.from({length:rows*2},(_,k)=>Math.max(0,Math.min(1,
      ramp===horizontal ? n*rows/8 - (rows-1-(k>>1)) : n/4 - (k&1)))),
  })));
  const reverse=glyphs.map((glyph,index)=>{
    if (i && index<=fullIndex(i+1)) return fullIndex(i+1)-index;
    const ramp=horizontal.includes(glyph) ? horizontal : vertical;
    return glyphs.indexOf(ramp[8-ramp.indexOf(glyph)]!);
  });
  return {bars,reverse};
});
export function reverseBlock(mode:number,index:number):number {
  return choices[mode-1]!.reverse[index]!;
}

export function blockIndex(samples:Float32Array, mode:number):number {
  let sum=0;
  for (const value of samples) sum+=value;
  const size=samples.length;
  if (sum<=0) return 0;
  if (sum>=size) return fullIndex(mode);
  const mean=sum/size;
  const level=Math.round(mean*8);
  // Compare the best mask with the two bars nearest in density. Reward ink
  // over stronger samples and penalize changes in total cell brightness.
  const [h,v]=choices[mode-1]!.bars;
  let best=0, score=-Infinity;
  for (const ramp of [h!,v!]) {
    const bar=ramp[level]!;
    let value=-Math.abs(level*size/8-sum)*.25;
    for (let k=0;k<size;k++) value+=(samples[k]!-mean)*bar.weights[k]!;
    if (value>score+.01) { best=bar.index; score=value; }
  }
  if (mode>1) {
    const mask=gridIndex(samples);
    let value=-Math.abs(Math.round(sum)-sum)*.25;
    for (let k=0;k<size;k++) if (mask>>k&1) value+=samples[k]!-mean;
    if (value>score+.01) return mask;
  }
  return best;
}
