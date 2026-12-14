import type { KnowledgeIndex, RetrievalResult } from "@/lib/types";

/**
 * Keyword retrieval (BM25). Used when no embedding API key is configured,
 * e.g. when the chat runs on Anthropic, which has no embeddings endpoint.
 * It needs no API calls and no extra dependencies, and works well for
 * small, well-structured knowledge bases such as FAQs and policies.
 */

const STOPWORDS = new Set(
  (
    "a an the and or but if then of to in on at for from by with about as into is are was were be been being " +
    "do does did doing have has had i me my we our you your it its this that these those there here what which who whom " +
    "how when where why can could would should will shall may might must just so than too very not no yes please hi hello " +
    "thanks thank any some all get got want need like know tell let im ive id"
  ).split(" "),
);

/** Common phrasings mapped to the words the knowledge base uses. */
const SYNONYMS: Record<string, string[]> = {
  us: ["united", "states"],
  usa: ["united", "states"],
  america: ["united", "states"],
  states: ["united", "states"],
  refund: ["return", "refund"],
  money: ["refund"],
  send: ["return", "ship"],
  delivery: ["shipping", "deliver"],
  deliver: ["shipping", "deliver"],
  cost: ["price", "cost"],
  costs: ["price", "cost"],
  much: ["price"],
  broken: ["warranty", "damaged", "defect"],
  broke: ["warranty", "damaged", "defect"],
  ripped: ["warranty", "repair", "damaged"],
  torn: ["warranty", "repair", "damaged"],
  fix: ["repair"],
  swap: ["exchange"],
  large: ["l"],
  medium: ["m"],
  small: ["s"],
};

/** "shipp" -> "ship", "stopp" -> "stop". */
function undouble(word: string): string {
  return /([b-df-hj-np-tv-z])\1$/.test(word) && !word.endsWith("ll") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

/** Very light stemming: enough to match "returns"/"return", "shipping"/"ship". */
function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return undouble(word.slice(0, -3));
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith("ed")) return undouble(word.slice(0, -2));
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0 && !STOPWORDS.has(w));
}

/** Splits text into stemmed search terms, without stopwords. */
export function tokenize(text: string): string[] {
  return words(text).map(stem);
}

/** Each query word with the alternatives (its synonyms) that also count as a match. */
function queryTerms(text: string): Array<{ term: string; alts: string[] }> {
  const seen = new Set<string>();
  const out: Array<{ term: string; alts: string[] }> = [];
  for (const w of words(text)) {
    const term = stem(w);
    if (seen.has(term)) continue;
    seen.add(term);
    out.push({ term, alts: [term, ...(SYNONYMS[w] ?? []).map(stem)] });
  }
  return out;
}

const K1 = 1.2;
const B = 0.75;

interface Bm25Model {
  docs: Array<{ tf: Map<string, number>; length: number }>;
  idf: Map<string, number>;
  avgLength: number;
}

const modelCache = new WeakMap<KnowledgeIndex, Bm25Model>();

function buildModel(index: KnowledgeIndex): Bm25Model {
  const cached = modelCache.get(index);
  if (cached) return cached;

  const docs = index.chunks.map((c) => {
    const tokens = tokenize(c.text);
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { tf, length: tokens.length };
  });
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const n = docs.length;
  const idf = new Map<string, number>();
  for (const [t, f] of df) idf.set(t, Math.log(1 + (n - f + 0.5) / (f + 0.5)));
  const avgLength = docs.reduce((s, d) => s + d.length, 0) / Math.max(n, 1);

  const model = { docs, idf, avgLength };
  modelCache.set(index, model);
  return model;
}

/**
 * Ranks chunks with BM25. The confidence score is the share of the query's
 * informative words (weighted by rarity) that the best chunk contains, so it
 * is always between 0 and 1. Words the knowledge base has never seen count
 * against confidence: "do you sell kayaks?" scores low because no document
 * mentions kayaks.
 */
export function keywordSearch(
  index: KnowledgeIndex,
  query: string,
  options: { topK: number; minScore: number },
): RetrievalResult {
  const model = buildModel(index);
  const groups = queryTerms(query);
  const terms = [...new Set(groups.flatMap((g) => g.alts))];
  // A word's weight is the rarest of its forms; words the knowledge base has
  // never seen get the highest possible weight so they lower confidence.
  const maxIdf = Math.max(...model.idf.values(), 1);
  const weight = (g: { alts: string[] }) => {
    const known = g.alts.map((a) => model.idf.get(a)).filter((v): v is number => v !== undefined);
    return known.length ? Math.max(...known) : maxIdf;
  };

  const scored = index.chunks.map((chunk, i) => {
    const doc = model.docs[i];
    let score = 0;
    for (const t of terms) {
      const f = doc.tf.get(t);
      if (!f) continue;
      const idf = model.idf.get(t) ?? 0;
      score += idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * doc.length) / model.avgLength)));
    }
    return { chunk, doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, options.topK).filter((s) => s.score > 0);

  // Coverage: how much of the user's question the best chunk speaks to.
  const totalWeight = groups.reduce((s, g) => s + weight(g), 0);
  const covered = (doc: Bm25Model["docs"][number]) =>
    groups.reduce((s, g) => s + (g.alts.some((a) => doc.tf.has(a)) ? weight(g) : 0), 0);
  const coverage = top.length && totalWeight > 0 ? Math.max(...top.map((s) => covered(s.doc))) / totalWeight : 0;

  return {
    chunks: top.map(({ chunk, score }) => ({
      id: chunk.id,
      text: chunk.text,
      source: chunk.source,
      score: Math.round(score * 1000) / 1000,
    })),
    topScore: Math.round(coverage * 1000) / 1000,
    confident: coverage >= options.minScore,
  };
}
