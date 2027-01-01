"""Regenerate the optional display font from the compiled block renderer.

Run after building Web with Python 3 and fontTools. Rendering and copied
characters use the original geometry and Unicode even without the font.
"""
import json
from pathlib import Path
import subprocess
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

web = Path(__file__).resolve().parents[1]
script = """
import {blockSets, blockShape} from './dist/assets/art/blocks.js';
let chars = new Set(Object.values(blockSets).join(''));
console.log(JSON.stringify([...chars].filter(c=>c!==' ').map(c=>[c.codePointAt(0), blockShape(c)])));
"""
data = json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=web))
glyphs = {}
cmap = {}
def glyph(name, rects):
    pen = TTGlyphPen(None)
    for x, y, r, b in rects:
        left, right = round(720*x), round(720*r)
        top, bottom = 960-round(1200*y), 960-round(1200*b)
        pen.moveTo((left, top))
        pen.lineTo((right, top))
        pen.lineTo((right, bottom))
        pen.lineTo((left, bottom))
        pen.closePath()
    glyphs[name] = pen.glyph()

glyph('.notdef', [])
glyph('space', [])
cmap[32] = 'space'
for code, rects in sorted(data):
    name = f'u{code:05X}'
    cmap[code] = name
    glyph(name, rects)
font = FontBuilder(1200, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap(cmap)
font.setupGlyf(glyphs)
font.setupHorizontalMetrics({name:(720, getattr(g,'xMin',0)) for name,g in glyphs.items()})
font.setupHorizontalHeader(ascent=960, descent=-240, lineGap=0)
font.setupNameTable(dict(familyName='IME Grid',styleName='Regular',fullName='IME Grid Regular',
                         psName='IMEGrid-Regular',uniqueFontIdentifier='IMEGrid-Regular-1.0',
                         version='Version 1.0'))
font.setupOS2(sTypoAscender=960,sTypoDescender=-240,usWinAscent=960,usWinDescent=240)
font.setupPost(isFixedPitch=1)
font.setupMaxp()
font.font.recalcTimestamp = False
font.font['head'].created = font.font['head'].modified = 3881520000
output = web/'src/art/IMEGrid.ttf'
font.save(output)
shared = web.parent/'Shared'
if (shared/'ArtEngineBlocks.swift').is_file():
    (shared/output.name).write_bytes(output.read_bytes())
print(len(data), 'blocks,', output.stat().st_size, 'bytes')
