export type Names = readonly [string, string, string];
export const groups = {
  joy: ['开心', '喜び', 'Joy'],
  sad: ['难过', '悲しみ', 'Sadness'],
  anger: ['生气', '怒り', 'Anger'],
  reaction: ['惊讶与困惑', '驚き・戸惑い', 'Reactions'],
  love: ['喜欢与害羞', '好き・照れ', 'Affection'],
  greeting: ['问候', 'あいさつ', 'Greetings'],
  action: ['动作', '動作', 'Actions'],
  daily: ['日常', '暮らし', 'Daily life'],
  animal: ['动物', '動物', 'Animals'],
  nature: ['自然与节日', '自然・行事', 'Nature & holidays'],
  object: ['物品与符号', '物・記号', 'Objects & symbols'],
  style: ['风格与角色', 'テイスト・キャラ', 'Styles & characters'],
} as const;
export type Group = keyof typeof groups;
export type Kind = 'all' | 'single' | 'multi';
export interface Data {
  topics: { id: string; group: Group; names: Names; terms: string; items: (string | number)[] }[];
  keywords: Record<number, string>;
}
export interface Topic {
  id: string;
  group: Group;
  names: Names;
  terms: string[];
  ids: number[];
}
export interface Face {
  text: string;
  lines: number;
  topic: Topic;
}
export interface Filter {
  query: string;
  kind: Kind;
  group: Group | null;
  topic: Topic | null;
  saved: ReadonlySet<string> | null;
}

// Normalize search keys only. In particular, the two spaces in a drawing must stay distinct.
export function fold(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 96)).trim();
}
const terms = (value: string): string[] => [...new Set(fold(value).split('|'))];
const general = Object.fromEntries(Object.entries(groups).map(([key, names]) => [key, names.map(fold)])) as Record<Group, string[]>;
const synonyms = [
  '猫|小猫|猫猫|猫咪|喵|ねこ|にゃん|cat|cats|kitty|kitten',
  'うさぎ|兔子|兔兔|小兔子|兔|rabbit|bunny|rabbits',
  '狗狗|小狗|狗|犬|いぬ|dog|dogs|puppy',
  '可爱|萌|可愛|可愛い|かわいい|kawaii|cute|adorable',
  '高兴|开心|開心|快乐|嬉しい|うれしい|happy|happiness|glad',
  '生气|愤怒|发火|怒る|おこる|angry|mad',
  '笑脸|微笑|笑顔|えがお|smile|smiling',
  '哭|哭泣|流泪|泣く|なく|cry|crying|tears',
  '伤心|难过|悲伤|悲しい|かなしい|sad|sadness',
  '喜欢|喜欢你|爱你|好き|すき|love',
  '拥抱|抱抱|抱一抱|ハグ|ぎゅー|hug|hugs|hugging',
  '睡觉|睡眠|睡着|寝る|ねる|sleep|sleeping|asleep',
  '谢谢|感谢|谢谢你|ありがとう|感謝|thanks|thank|thx',
].map(terms);
const equivalents = new Map(synonyms.flatMap(words => words.map(word => [word, words] as const)));

function matches(aliases: string[], word: string): boolean {
  const related = equivalents.get(word);
  if (related) return related.some(key => aliases.includes(key));
  if (aliases.includes(word)) return true;
  // Match English at word boundaries so "cat" doesn't find "catch" or "vacation".
  if (/^[a-z0-9]+$/.test(word)) {
    return aliases.some(alias => alias.split(/[ -]/).some(part => part === word || (word.length >= 3 && part.startsWith(word))));
  }
  return aliases.some(alias => alias.includes(word));
}

const featured = ['smile', 'cat', 'happy', 'hug', 'cry', 'rabbit', 'angry', 'good-night', 'kiss', 'dog', 'heart', 'thanks'];
export class Library {
  readonly faces: Face[] = [];
  readonly topics: Topic[] = [];
  private readonly ordered: Topic[];
  private readonly taggedTerms = new Map<string, number[]>();
  private query = '';
  private readonly rank = new Map<Topic, number>();
  private readonly hits: Uint8Array;

  constructor(data: Data) {
    for (const entry of data.topics) {
      const topic: Topic = {
        id: entry.id, group: entry.group, names: entry.names,
        terms: terms([entry.id, ...entry.names, entry.terms].join('|')), ids: [],
      };
      this.topics.push(topic);
      for (const item of entry.items) {
        if (typeof item === 'number') topic.ids.push(item);
        else {
          const id = this.faces.length;
          const tags = data.keywords[id];
          if (tags) {
            for (const tag of terms(tags)) {
              const bucket = this.taggedTerms.get(tag) ?? [];
              bucket.push(id);
              this.taggedTerms.set(tag, bucket);
            }
          }
          this.faces.push({ text: item, topic, lines: item.includes('\n') ? item.split('\n').length : 1 });
          topic.ids.push(id);
        }
      }
    }
    const rank = (t: Topic): number => featured.includes(t.id) ? featured.indexOf(t.id) : featured.length;
    this.ordered = [...this.topics].sort((a, b) => rank(a) - rank(b));
    this.hits = new Uint8Array(this.faces.length);
    this.hits.fill(1);
  }

  // Intersect IDs, not category names: a drawing tagged both "cat" and "tea" should be
  // searchable by "猫 tea" even when the two labels came from different dictionaries.
  private search(query: string): void {
    const literal = query.trim();
    if (literal === this.query) return;
    this.query = literal;
    this.rank.clear();
    this.hits.fill(1);
    if (!literal) return;
    const wordHits = new Uint8Array(this.faces.length);
    const phrase = fold(literal).replace(/\s+/g, ' ');
    const words = new Set(phrase.split(' '));
    for (const word of words) {
      wordHits.fill(0);
      const byGroup = new Set((Object.keys(groups) as Group[]).filter(g => matches(general[g], word)));
      for (const topic of this.topics) {
        const direct = matches(topic.terms, word);
        if (!direct && !byGroup.has(topic.group)) continue;
        this.rank.set(topic, (this.rank.get(topic) ?? 0) + (direct ? 2 : 1));
        for (const id of topic.ids) wordHits[id] = 1;
      }
      for (const [tag, ids] of this.taggedTerms) {
        if (matches([tag], word)) for (const id of ids) wordHits[id] = 1;
      }
      for (let i = 0; i < this.hits.length; i++) if (!wordHits[i]) this.hits[i] = 0;
    }
    // A full alias such as “happy tears” takes precedence over independent synonyms.
    if (phrase.includes(' ')) {
      for (const topic of this.topics) {
        if (!topic.terms.includes(phrase)) continue;
        this.rank.set(topic, words.size * 2 + 1);
        for (const id of topic.ids) this.hits[id] = 1;
      }
    }
    if (!equivalents.has(phrase) && !/^[a-z0-9\s-]+$/i.test(literal)) {
      for (let i = 0; i < this.faces.length; i++) {
        if (!this.hits[i] && this.faces[i]!.text.includes(literal)) this.hits[i] = 1;
      }
    }
  }

  includes(id: number, kind: Kind, saved: ReadonlySet<string> | null): boolean {
    const face = this.faces[id]!;
    return !!this.hits[id] && (kind === 'all' || (kind === 'multi') === (face.lines > 1)) &&
      (!saved || saved.has(face.text));
  }

  select({ query, group, topic, saved, kind }: Filter): Face[] {
    this.search(query);
    const candidates = topic ? [topic] : this.ordered.filter(t => !group || t.group === group);
    if (this.rank.size) candidates.sort((a, b) => (this.rank.get(b) ?? 0) - (this.rank.get(a) ?? 0));
    const seen = new Uint8Array(this.faces.length);
    const results: Face[] = [];
    // Assign each hit to its most relevant topic first, then interleave non-empty buckets.
    // This also preserves secondary category names when the user drills into one topic.
    let pending: Face[][] = [];
    for (const t of candidates) {
      const bucket: Face[] = [];
      for (const id of t.ids) {
        if (seen[id] || !this.includes(id, kind, saved)) continue;
        const face = this.faces[id]!;
        bucket.push(face.topic === t ? face : { ...face, topic: t });
        seen[id] = 1;
      }
      if (bucket.length) pending.push(bucket);
    }
    for (let i = 0; pending.length; i++) {
      const next: Face[][] = [];
      for (const bucket of pending) {
        results.push(bucket[i]!);
        if (bucket.length > i + 1) next.push(bucket);
      }
      pending = next;
    }
    return results;
  }
}
