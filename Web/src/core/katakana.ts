import { graphemes } from './unicode.js';

const mappings = new Map<string, string>();
const fullwidth = Array.from('。「」、・ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン');
const halfwidth = Array.from('｡｢｣､･ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ');
for (let index = 0; index < fullwidth.length; index += 1) mappings.set(fullwidth[index] ?? '', halfwidth[index] ?? '');
for (let cp = 0x3041; cp <= 0x3096; cp += 1) {
  const hiragana = String.fromCodePoint(cp);
  const katakana = String.fromCodePoint(cp + 0x60);
  const halfwidth = mappings.get(katakana) ?? katakana;
  mappings.set(hiragana, halfwidth);
}
for (let value = 0xff61; value <= 0xff9d; value += 1) mappings.set(String.fromCodePoint(value), String.fromCodePoint(value));
mappings.set('\u3099', '\u3099');
mappings.set('\u309A', '\u309A');
mappings.set('\uFF9E', '\u3099');
mappings.set('\uFF9F', '\u309A');

export function toHalfwidthKatakana(input: string): string {
  return graphemes(input).map(original => {
    const decomposed = Array.from(original.normalize('NFD'));
    if (!decomposed.every(value => mappings.has(value))) return original;
    return decomposed.map(value => mappings.get(value) ?? '').join('');
  }).join('');
}
