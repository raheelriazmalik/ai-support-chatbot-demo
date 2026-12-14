import { readFile } from "node:fs/promises";
import path from "node:path";
import type { KnowledgeIndex } from "@/lib/types";

export const INDEX_PATH = path.join(process.cwd(), "data", "index.json");

let cached: KnowledgeIndex | undefined;

/**
 * Loads the vector index produced by `npm run ingest`. It is read once per
 * server instance and kept in memory (about 100 chunks, so this is cheap).
 * For thousands of documents, swap this for pgvector or a hosted vector DB.
 */
export async function loadIndex(): Promise<KnowledgeIndex> {
  if (cached) return cached;
  let raw: string;
  try {
    raw = await readFile(INDEX_PATH, "utf8");
  } catch {
    throw new Error("Knowledge base index not found at data/index.json. Run `npm run ingest` first.");
  }
  const parsed = JSON.parse(raw) as KnowledgeIndex;
  // Indexes built before keyword mode existed have no `mode` field.
  cached = { ...parsed, mode: parsed.mode ?? "embeddings" };
  return cached;
}
