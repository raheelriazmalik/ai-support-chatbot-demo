import type { KnowledgeIndex, RetrievalResult } from "@/lib/types";
import { keywordSearch } from "./keyword";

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
  /** Confidence threshold for embeddings mode (cosine similarity). */
  minScore: number;
  /** Confidence threshold for keyword mode (share of the question covered, 0 to 1). */
  minKeywordScore?: number;
}

/** Ranks every chunk in the index against an already-embedded query. */
export function searchIndex(index: KnowledgeIndex, queryEmbedding: number[], options: SearchOptions): RetrievalResult {
  const ranked = index.chunks
    .map(({ embedding, ...chunk }) => {
      if (!embedding) throw new Error("This index has no embeddings. Run `npm run ingest` with OPENAI_API_KEY set.");
      return { ...chunk, score: cosineSimilarity(queryEmbedding, embedding) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, options.topK);

  const topScore = ranked[0]?.score ?? 0;
  return { chunks: ranked, topScore, confident: topScore >= options.minScore };
}

/** A function that turns text into an embedding vector. Injected so tests don't call the API. */
export type EmbedFn = (text: string) => Promise<number[]>;

/** Searches the index with whichever method it was built for. */
export async function retrieve(
  query: string,
  deps: { index: KnowledgeIndex; embed?: EmbedFn },
  options: SearchOptions,
): Promise<RetrievalResult> {
  if (deps.index.mode === "keyword") {
    return keywordSearch(deps.index, query, { topK: options.topK, minScore: options.minKeywordScore ?? 0.5 });
  }
  if (!deps.embed) throw new Error("Embeddings index needs an embed function (OPENAI_API_KEY).");
  const embedding = await deps.embed(query);
  return searchIndex(deps.index, embedding, options);
}
