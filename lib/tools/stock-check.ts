import type { Product } from "@/lib/types";

export type StockCheckResult =
  | {
      status: "found";
      product: { id: string; name: string; priceCad: number };
      size: string;
      inStock: boolean;
      quantity: number;
      /** Other sizes that are in stock, so the assistant can suggest them. */
      availableSizes: string[];
    }
  | {
      status: "size_required" | "size_not_offered";
      product: { id: string; name: string; priceCad: number };
      sizesOffered: string[];
      availableSizes: string[];
    }
  | {
      status: "product_not_found";
      suggestions: string[];
    };

const SIZE_ALIASES: Record<string, string> = {
  "extra small": "XS",
  xsmall: "XS",
  small: "S",
  medium: "M",
  med: "M",
  large: "L",
  "extra large": "XL",
  xlarge: "XL",
  "xx large": "XXL",
  "2xl": "XXL",
  onesize: "One size",
  "one size": "One size",
  regular: "Regular",
  long: "Long",
};

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function normalizeSize(size: string, offered: string[]): string | null {
  const n = normalize(size);
  const alias = SIZE_ALIASES[n] ?? SIZE_ALIASES[n.replace(/\s/g, "")];
  const candidate = alias ?? size.trim();
  return offered.find((s) => normalize(s) === normalize(candidate)) ?? null;
}

/** Scores how well a product name matches a query by shared words (0 to 1). */
function nameScore(query: string, name: string): number {
  const q = normalize(query);
  const n = normalize(name);
  if (!q) return 0;
  if (n === q) return 1;
  if (n.includes(q)) return 0.9;
  const qWords = q.split(" ").filter((w) => w.length > 1);
  const nWords = new Set(n.split(" "));
  const shared = qWords.filter((w) => nWords.has(w)).length;
  return qWords.length ? (shared / qWords.length) * 0.8 : 0;
}

export function findProduct(products: Product[], query: string): { product: Product | null; suggestions: string[] } {
  const ranked = products
    .map((p) => ({ p, score: Math.max(nameScore(query, p.name), normalize(query) === normalize(p.id) ? 1 : 0) }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (best && best.score >= 0.5) return { product: best.p, suggestions: [] };
  return { product: null, suggestions: ranked.filter((r) => r.score > 0).slice(0, 3).map((r) => r.p.name) };
}

export function checkStock(products: Product[], productName: string, size?: string): StockCheckResult {
  const { product, suggestions } = findProduct(products, productName);
  if (!product) return { status: "product_not_found", suggestions };

  const summary = { id: product.id, name: product.name, priceCad: product.priceCad };
  const availableSizes = product.sizes.filter((s) => (product.stock[s] ?? 0) > 0);

  // Products with one size don't need the customer to choose.
  const requested = size?.trim() ? size : product.sizes.length === 1 ? product.sizes[0] : "";
  if (!requested) {
    return { status: "size_required", product: summary, sizesOffered: product.sizes, availableSizes };
  }

  const matched = normalizeSize(requested, product.sizes);
  if (!matched) {
    return { status: "size_not_offered", product: summary, sizesOffered: product.sizes, availableSizes };
  }

  const quantity = product.stock[matched] ?? 0;
  return {
    status: "found",
    product: summary,
    size: matched,
    inStock: quantity > 0,
    quantity,
    availableSizes,
  };
}
