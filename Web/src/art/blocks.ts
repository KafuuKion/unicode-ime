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
export const blockSets = {
  fineBlocks:' ▁▂▃▄▅▆▇█', verticalBlocks:' ▏▎▍▌▋▊▉█',
  quarters:grids[0]!.join(''), sixths:grids[1]!.join(''), eighths:grids[2]!.join(''),
};
type Rect = [number,number,number,number];
const shapes = new Map<string,Rect[]>();
for (let n=1;n<=8;n++) {
  shapes.set(blockSets.fineBlocks[n]!, [[0,1-n/8,1,1]]);
  shapes.set(blockSets.verticalBlocks[n]!, [[0,0,n/8,1]]);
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
  const i = grids.findIndex(grid=>grid.length===glyphs.length && grid.every((glyph,j)=>glyph===glyphs[j]));
  return i<0 ? 0 : i+2;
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
