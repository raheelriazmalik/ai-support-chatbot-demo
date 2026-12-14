import type { RetrievalResult, VectorIndex } from "@/lib/types";

/** Cosine similarity between two vectors of the same length. */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface SearchOptions {
  topK: number;
  minScore: number;
}

/** Ranks every chunk in the index against an already-embedded query. */
export function searchIndex(index: VectorIndex, queryEmbedding: number[], options: SearchOptions): RetrievalResult {
  const ranked = index.chunks
    .map(({ embedding, ...chunk }) => ({ ...chunk, score: cosineSimilarity(queryEmbedding, embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, options.topK);

  const topScore = ranked[0]?.score ?? 0;
  return { chunks: ranked, topScore, confident: topScore >= options.minScore };
}

/** A function that turns text into an embedding vector. Injected so tests don't call the API. */
export type EmbedFn = (text: string) => Promise<number[]>;

export async function retrieve(
  query: string,
  deps: { index: VectorIndex; embed: EmbedFn },
  options: SearchOptions,
): Promise<RetrievalResult> {
  const embedding = await deps.embed(query);
  return searchIndex(deps.index, embedding, options);
}
