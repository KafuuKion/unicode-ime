import test from 'node:test';
import assert from 'node:assert/strict';
import { HOST_STYLE_ORDER, STYLE_GROUPS, styleTable, TEXT_STYLES, transformTextStyle } from '../src/core/textStyles.js';

const representative: Readonly<Record<string,string>> = {
  circled:'Ⓐⓐ0', negativeCircled:'🅐🅐⓿', mathBold:'𝐀𝐚𝟎',
  boldFraktur:'𝕬𝖆0', boldItalic:'𝑨𝒂0', boldScript:'𝓐𝓪0', doubleStruck:'𝔸𝕒𝟘',
  monospace:'𝙰𝚊𝟶', sans:'𝖠𝖺𝟢', sansBold:'𝗔𝗮𝟬', sansBoldItalic:'𝘼𝙖0',
  sansItalic:'𝘈𝘢0', parenthesized:'⒜⒜0', regionalIndicator:'🇦🇦0', squared:'🄰🄰0',
  negativeSquared:'🅰🅰0', acute:'Áá0', cjkThai:'ﾑﾑ0', curvy1:'คค0', curvy2:'αα0',
  curvy3:'คค0', fauxCyrillic:'Да0', fauxEthiopic:'ልል0', mathFraktur:'𝔄𝔞0',
  rockDots:'Ää0', smallCaps:'ᴀᴀ0', stroked:'ȺȺ0', subscript:'ₐₐ₀', superscript:'ᴬᵃ⁰',
  inverted:'ꓯɐ0', invertedBackwards:'0ɐꓯ', reversed:'AA0', reversedBackwards:'0AA',
};

test('all 33 reviewed style tables have 95 printable-ASCII scalar entries', () => {
  assert.equal(TEXT_STYLES.length,33);
  for(const style of TEXT_STYLES) assert.equal(styleTable(style.id).length,95,style.title);
});

test('the catalog cards list every style exactly once in host order', () => {
  assert.deepEqual(STYLE_GROUPS.map(family=>family.length),[10,2,7,6,8]);
  assert.deepEqual([...HOST_STYLE_ORDER].sort(),TEXT_STYLES.map(style=>style.id).sort());
  assert.deepEqual(HOST_STYLE_ORDER.slice(0,4),['sans','sansBold','sansItalic','sansBoldItalic']);
});

test('every style has an independent representative native vector', () => {
  for(const style of TEXT_STYLES) assert.equal(transformTextStyle('Aa0',style.id),representative[style.id],style.title);
});

test('backwards variants preserve graphemes', () => {
  assert.equal(transformTextStyle('A👩🏽‍💻é漢','invertedBackwards'),'漢ǝ́👩🏽‍💻ꓯ');
  assert.equal(transformTextStyle('A👩🏽‍💻é漢','reversedBackwards'),'漢ɘ́👩🏽‍💻A');
});

test('style conversion preserves unsupported text without normalization',()=>{
  assert.equal(transformTextStyle('漢é👩🏽‍💻','sans'),'漢𝖾́👩🏽‍💻');
});
