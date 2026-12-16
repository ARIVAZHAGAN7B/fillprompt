// Rank related prompts for detail pages.
// Candidates are narrowed first (shared category / type / model) so static builds stay fast.

type Scored<T> = { score: number; item: T };

function topN<T>(scored: Scored<T>[], n: number): T[] {
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n).map((s) => s.item);
}

export function relatedImages<T extends { slug: string; model: string; cats: string[]; likes: number }>(
  current: T,
  pool: T[],
  n = 4,
): T[] {
  const catSet = new Set(current.cats);
  const scored: Scored<T>[] = [];
  for (const x of pool) {
    if (x.slug === current.slug) continue;
    let shared = 0;
    for (const c of x.cats) if (catSet.has(c)) shared++;
    if (!shared) continue;
    let score = shared * 5;
    if (x.model === current.model) score += 3;
    score += Math.log10(1 + (x.likes || 0)) / 2;
    scored.push({ score, item: x });
  }
  return topN(scored, n);
}

export function relatedVideos<T extends { slug: string; model: string; cats?: string[]; likes: number }>(
  current: T,
  pool: T[],
  n = 4,
): T[] {
  const cats = new Set(current.cats || []);
  const scored: Scored<T>[] = [];
  for (const x of pool) {
    if (x.slug === current.slug) continue;
    let score = 0;
    for (const c of x.cats || []) if (cats.has(c)) score += 5;
    if (x.model === current.model) score += 4;
    if (!score) continue;
    score += Math.log10(1 + (x.likes || 0)) / 2;
    scored.push({ score, item: x });
  }
  const picked = topN(scored, n);
  if (picked.length >= n) return picked;
  const seen = new Set(picked.map((p) => p.slug));
  for (const x of pool) {
    if (x.slug === current.slug || seen.has(x.slug)) continue;
    if (x.model === current.model) {
      picked.push(x);
      seen.add(x.slug);
      if (picked.length >= n) break;
    }
  }
  return picked;
}

// Text prompts: about 10,000 of them, so comparing every pair (~100 million) is out. An inverted index
// (word -> prompts) is built once per pool; each page then only scores the prompts that share a word.

type TextLike = { slug: string; title: string; desc?: string; model: string; type: string; forDevs: boolean; source?: string };

/** Words too common in prompt titles and summaries to say what a prompt is about. */
const STOP = new Set(
  (
    'the and for with you your yours are this that from into what when where which who will would can could should ' +
    'not but all any each how its it has have had was were been being our out use used using than then them they ' +
    'their there these those such very more most some other also just about over under via per ' +
    'prompt prompts act acts acting assistant help helps helper make makes create creates write writes generate ' +
    'generates expert professional specialist best guide based tool tools new one two get gets give gives provide ' +
    'provides user users ai gpt chatgpt claude gemini llm model models agent agents rule rules mode'
  ).split(' '),
);
/** A word in more prompts than this is skipped: it would pull in hundreds of loose matches. */
const MAX_DF = 400;

/** Meaningful words of a title and summary: lower case, three letters or more, plural -s dropped. */
export function textWords(title: string, desc = ''): string[] {
  const out = new Set<string>();
  for (let w of `${title} ${desc}`.toLowerCase().match(/[a-z0-9]+/g) || []) {
    if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
    if (w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w)) out.add(w);
  }
  return [...out];
}

const titleKey = (t: string) => (t.toLowerCase().match(/[a-z0-9]+/g) || []).join(' ');

/** Near copies: the same title, or titles that share nearly every word. */
function nearCopy(a: string[], b: string[], at: string, bt: string): boolean {
  if (titleKey(at) === titleKey(bt)) return true;
  if (!a.length || !b.length) return false;
  const bs = new Set(b);
  let shared = 0;
  for (const w of a) if (bs.has(w)) shared++;
  return shared / (a.length + b.length - shared) >= 0.8;
}

type RelatedIndex<T> = (current: T) => T[];
const textIndexes = new WeakMap<object, Map<number, RelatedIndex<any>>>();

/**
 * Related text prompts for every prompt in `pool`, built once. Prompts that share rare words in their title
 * and summary score by how rare those words are; the same topic adds 6 and the same type 3, so among
 * comparable matches those come first. A prompt from the same collection that is a near copy is left out,
 * and so is a second prompt with the same title. Fewer than `n` matches are topped up from the same topic
 * and type.
 */
export function relatedTextIndex<T extends TextLike>(pool: T[], n = 6, topicOf?: (t: T) => string): RelatedIndex<T> {
  const N = pool.length;
  const topics = pool.map((t) => (topicOf ? topicOf(t) : ''));
  const titleWords = pool.map((t) => textWords(t.title));
  const wordsOf = pool.map((t) => textWords(t.title, t.desc || ''));
  const postings = new Map<string, number[]>();
  wordsOf.forEach((ws, i) => {
    for (const w of ws) {
      let list = postings.get(w);
      if (!list) postings.set(w, (list = []));
      list.push(i);
    }
  });
  const idf = new Map<string, number>();
  for (const [w, list] of postings) idf.set(w, list.length > MAX_DF || list.length < 2 ? 0 : Math.log(N / list.length));
  // Prompts by topic and type, for topping up.
  const byGroup = new Map<string, number[]>();
  pool.forEach((t, i) => {
    const k = topics[i] + '|' + t.type;
    let list = byGroup.get(k);
    if (!list) byGroup.set(k, (list = []));
    list.push(i);
  });
  const at = new Map(pool.map((t, i) => [t.slug, i]));
  const score = new Float64Array(N);
  const cache = new Map<number, T[]>();

  const pick = (i: number): T[] => {
    const me = pool[i];
    const touched: number[] = [];
    const myTitle = new Set(titleWords[i]);
    for (const w of wordsOf[i]) {
      // A word from this prompt's title says more about it than one only in its summary.
      const weight = idf.get(w)! * (myTitle.has(w) ? 1.5 : 1);
      if (!weight) continue;
      for (const j of postings.get(w)!) {
        if (j === i) continue;
        if (score[j] === 0) touched.push(j);
        score[j] += weight;
      }
    }
    const scored: [number, number][] = [];
    for (const j of touched) {
      const x = pool[j];
      let s = score[j];
      score[j] = 0;
      if (topics[j] === topics[i]) s += 6;
      if (x.type === me.type) s += 3;
      scored.push([s, j]);
    }
    scored.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const out: T[] = [];
    const titles = new Set([titleKey(me.title)]);
    const take = (j: number) => {
      const x = pool[j];
      if (j === i || out.includes(x)) return;
      if (titles.has(titleKey(x.title))) return;
      if (x.source === me.source && nearCopy(titleWords[i], titleWords[j], me.title, x.title)) return;
      titles.add(titleKey(x.title));
      out.push(x);
    };
    for (const [, j] of scored) {
      if (out.length >= n) break;
      take(j);
    }
    if (out.length < n) {
      // Top up with neighbours in the same topic and type, nearest in the list first.
      const group = byGroup.get(topics[i] + '|' + me.type) || [];
      const pos = group.indexOf(i);
      for (let d = 1; out.length < n && d < group.length; d++) {
        if (pos + d < group.length) take(group[pos + d]);
        if (out.length < n && pos - d >= 0) take(group[pos - d]);
      }
    }
    return out;
  };

  return (current: T) => {
    const i = at.get(current.slug);
    if (i === undefined) return [];
    let hit = cache.get(i);
    if (!hit) cache.set(i, (hit = pick(i)));
    return hit;
  };
}

/** Related prompts for one text prompt; the index behind it is built once per pool. */
export function relatedTexts<T extends TextLike>(current: T, pool: T[], n = 6, topicOf?: (t: T) => string): T[] {
  let byN = textIndexes.get(pool);
  if (!byN) textIndexes.set(pool, (byN = new Map()));
  let ix = byN.get(n);
  if (!ix) byN.set(n, (ix = relatedTextIndex(pool, n, topicOf)));
  return ix(current);
}
