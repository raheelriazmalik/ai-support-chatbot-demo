import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { chunkMarkdown, chunkProducts } from "@/lib/rag/chunk";
import { cosineSimilarity, retrieve, searchIndex } from "@/lib/rag/retrieve";
import type { KnowledgeIndex, Product } from "@/lib/types";

const data = (file: string) => readFileSync(path.join(__dirname, "..", "data", file), "utf8");

describe("chunkMarkdown", () => {
  it("creates one chunk per FAQ question, keeping the parent section as context", () => {
    const chunks = chunkMarkdown("faqs", data("faqs.md"));
    expect(chunks.length).toBeGreaterThanOrEqual(25);
    const giftCards = chunks.find((c) => c.source.section === "Do Trailhead gift cards expire?");
    expect(giftCards).toBeDefined();
    expect(giftCards!.text).toContain("Frequently Asked Questions > Gift cards and rewards > Do Trailhead gift cards expire?");
    expect(giftCards!.text).toContain("never expire");
  });

  it("gives every chunk a unique id and a document title", () => {
    for (const file of ["faqs.md", "shipping-policy.md", "returns-policy.md", "warranty.md"]) {
      const chunks = chunkMarkdown(file.replace(".md", ""), data(file));
      expect(new Set(chunks.map((c) => c.id)).size).toBe(chunks.length);
      expect(chunks.every((c) => c.source.title.length > 0)).toBe(true);
    }
  });

  it("ignores empty sections", () => {
    const chunks = chunkMarkdown("x", "# Title\n\n## Empty\n\n## Filled\nSome text");
    expect(chunks.map((c) => c.source.section)).toEqual(["Filled"]);
  });
});

describe("chunkProducts", () => {
  it("includes price and sizes but not stock levels", () => {
    const products = JSON.parse(data("products.json")) as Product[];
    const chunks = chunkProducts(products);
    expect(chunks).toHaveLength(products.length);
    expect(chunks[0].text).toContain("Price: $219.00 CAD");
    expect(chunks[0].text).not.toMatch(/stock/i);
  });
});

describe("cosineSimilarity", () => {
  it("is 1 for identical direction, 0 for orthogonal, -1 for opposite", () => {
    expect(cosineSimilarity([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1);
  });

  it("returns 0 for a zero vector and throws on length mismatch", () => {
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
    expect(() => cosineSimilarity([1], [1, 2])).toThrow();
  });
});

describe("searchIndex / retrieve", () => {
  const source = { docId: "d", title: "Doc", section: "s" };
  const index: KnowledgeIndex = {
    mode: "embeddings",
    embeddingModel: "test",
    dimensions: 3,
    createdAt: "",
    chunks: [
      { id: "returns", text: "returns", source, embedding: [1, 0, 0] },
      { id: "shipping", text: "shipping", source, embedding: [0, 1, 0] },
      { id: "warranty", text: "warranty", source, embedding: [0.7, 0.7, 0] },
    ],
  };

  it("ranks chunks by similarity and keeps the top K", () => {
    const result = searchIndex(index, [1, 0.1, 0], { topK: 2, minScore: 0.5 });
    expect(result.chunks.map((c) => c.id)).toEqual(["returns", "warranty"]);
    expect(result.confident).toBe(true);
  });

  it("flags low confidence when the best match is under the threshold", () => {
    const result = searchIndex(index, [0, 0, 1], { topK: 3, minScore: 0.5 });
    expect(result.topScore).toBeCloseTo(0);
    expect(result.confident).toBe(false);
  });

  it("embeds the query with the injected embedder", async () => {
    const embed = async (q: string) => (q.includes("ship") ? [0, 1, 0] : [1, 0, 0]);
    const result = await retrieve("when will it ship?", { index, embed }, { topK: 1, minScore: 0.5 });
    expect(result.chunks[0].id).toBe("shipping");
  });
});

describe("keyword retrieval (no embeddings)", async () => {
  const { keywordSearch, tokenize } = await import("@/lib/rag/keyword");
  const source = { docId: "d", title: "Doc", section: "s" };
  const index: KnowledgeIndex = {
    mode: "keyword",
    embeddingModel: null,
    dimensions: 0,
    createdAt: "",
    chunks: [
      { id: "returns", text: "Returns: you can return unworn items within 60 days for a full refund.", source },
      { id: "us", text: "Shipping to the United States costs a flat rate and is free on large orders.", source },
      { id: "warranty", text: "Warranty: Trailhead products have a lifetime guarantee against defects.", source },
    ],
  };
  const opts = { topK: 2, minScore: 0.5 };

  it("drops stopwords and stems words", () => {
    expect(tokenize("What is your Returns policy?")).toEqual(["return", "policy"]);
  });

  it("finds the matching chunk", () => {
    expect(keywordSearch(index, "How do returns work?", opts).chunks[0].id).toBe("returns");
  });

  it("matches synonyms such as US for United States", () => {
    const result = keywordSearch(index, "Do you ship to the US?", opts);
    expect(result.chunks[0].id).toBe("us");
    expect(result.confident).toBe(true);
  });

  it("is not confident about topics the knowledge base never mentions", () => {
    const result = keywordSearch(index, "Do you sell kayaks?", opts);
    expect(result.confident).toBe(false);
  });

  it("is used automatically by retrieve() for keyword indexes", async () => {
    const result = await retrieve("lifetime warranty", { index }, { topK: 1, minScore: 0.9, minKeywordScore: 0.5 });
    expect(result.chunks[0].id).toBe("warranty");
  });
});
