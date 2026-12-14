import { readFile } from "node:fs/promises";
import path from "node:path";
import type { VectorIndex } from "@/lib/types";

export const INDEX_PATH = path.join(process.cwd(), "data", "index.json");

let cached: VectorIndex | undefined;

/**
 * Loads the vector index produced by `npm run ingest`. It is read once per
 * server instance and kept in memory (about 100 chunks, so this is cheap).
 * For thousands of documents, swap this for pgvector or a hosted vector DB.
 */
export async function loadIndex(): Promise<VectorIndex> {
  if (cached) return cached;
  let raw: string;
  try {
    raw = await readFile(INDEX_PATH, "utf8");
  } catch {
    throw new Error("Knowledge base index not found at data/index.json. Run `npm run ingest` first.");
  }
  cached = JSON.parse(raw) as VectorIndex;
  return cached;
}
