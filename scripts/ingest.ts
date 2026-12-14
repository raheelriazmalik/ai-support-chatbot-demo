/**
 * Builds data/index.json from the Markdown docs and products in /data.
 *
 *   npm run ingest
 *
 * To use your own content: replace the .md files in /data (any number of them)
 * and products.json, then run this script again.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { embeddingsAvailable, embedTexts } from "@/lib/ai/provider";
import { getEnv } from "@/lib/env";
import { chunkMarkdown, chunkProducts } from "@/lib/rag/chunk";
import type { Chunk, KnowledgeIndex, Product } from "@/lib/types";

const DATA_DIR = path.join(process.cwd(), "data");
const BATCH_SIZE = 64;

async function main() {
  const files = (await readdir(DATA_DIR)).filter((f) => f.endsWith(".md")).sort();

  const chunks: Chunk[] = [];
  for (const file of files) {
    const markdown = await readFile(path.join(DATA_DIR, file), "utf8");
    const docChunks = chunkMarkdown(file.replace(/\.md$/, ""), markdown);
    console.log(`  ${file}: ${docChunks.length} chunks`);
    chunks.push(...docChunks);
  }

  const products = JSON.parse(await readFile(path.join(DATA_DIR, "products.json"), "utf8")) as Product[];
  const productChunks = chunkProducts(products);
  console.log(`  products.json: ${productChunks.length} chunks`);
  chunks.push(...productChunks);

  const ids = new Set<string>();
  for (const c of chunks) {
    if (ids.has(c.id)) throw new Error(`Duplicate chunk id: ${c.id}. Make headings unique within a document.`);
    ids.add(c.id);
  }

  let index: KnowledgeIndex;
  if (embeddingsAvailable()) {
    const env = getEnv();
    console.log(`Embedding ${chunks.length} chunks with ${env.EMBEDDING_MODEL}...`);
    const embeddings: number[][] = [];
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);
      embeddings.push(...(await embedTexts(batch.map((c) => c.text))));
    }
    index = {
      mode: "embeddings",
      embeddingModel: env.EMBEDDING_MODEL,
      dimensions: embeddings[0]?.length ?? 0,
      createdAt: new Date().toISOString(),
      // Rounding to 6 decimals keeps the file small with no measurable loss in ranking.
      chunks: chunks.map((c, i) => ({ ...c, embedding: embeddings[i].map((v) => Math.round(v * 1e6) / 1e6) })),
    };
  } else {
    console.log("No OPENAI_API_KEY: building a keyword (BM25) index instead of embeddings.");
    index = { mode: "keyword", embeddingModel: null, dimensions: 0, createdAt: new Date().toISOString(), chunks };
  }

  await writeFile(path.join(DATA_DIR, "index.json"), JSON.stringify(index));
  console.log(`Saved data/index.json (${index.chunks.length} chunks, ${index.mode} mode).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
