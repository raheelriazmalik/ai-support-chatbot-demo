import type { Chunk, Product } from "@/lib/types";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

interface Section {
  heading: string;
  parentHeading: string | null;
  body: string;
}

/**
 * Splits a Markdown document into sections at `##` and `###` headings.
 * A `###` section keeps its parent `##` heading as context, which matters for
 * FAQ files where each `###` is one question.
 */
function splitSections(markdown: string): { title: string; sections: Section[] } {
  const lines = markdown.split(/\r?\n/);
  let title = "";
  let currentH2: string | null = null;
  const sections: Section[] = [];
  let current: Section | null = null;

  const flush = () => {
    if (current && current.body.trim()) sections.push({ ...current, body: current.body.trim() });
    current = null;
  };

  for (const line of lines) {
    const h1 = /^#\s+(.*)$/.exec(line);
    const h2 = /^##\s+(.*)$/.exec(line);
    const h3 = /^###\s+(.*)$/.exec(line);
    if (h1 && !title) {
      title = h1[1].trim();
      current = { heading: "Overview", parentHeading: null, body: "" };
    } else if (h3) {
      flush();
      current = { heading: h3[1].trim(), parentHeading: currentH2, body: "" };
    } else if (h2) {
      flush();
      currentH2 = h2[1].trim();
      current = { heading: currentH2, parentHeading: null, body: "" };
    } else if (current) {
      current.body += `${line}\n`;
    }
  }
  flush();
  return { title, sections };
}

/**
 * Turns one Markdown document into retrieval chunks. Each chunk's text starts
 * with the document title and heading so the embedding carries that context.
 */
export function chunkMarkdown(docId: string, markdown: string): Chunk[] {
  const { title, sections } = splitSections(markdown);
  const docTitle = title || docId;
  return sections.map((section) => {
    const path = [docTitle, section.parentHeading, section.heading].filter(Boolean).join(" > ");
    return {
      id: `${docId}#${slugify(section.heading)}`,
      text: `${path}\n\n${section.body}`,
      source: { docId, title: docTitle, section: section.heading },
    };
  });
}

/**
 * One chunk per product. Stock levels are deliberately left out: they change
 * often, so the assistant must use the checkStock tool for availability.
 */
export function chunkProducts(products: Product[]): Chunk[] {
  return products.map((p) => ({
    id: `products#${p.id.toLowerCase()}`,
    text: [
      `Product catalog > ${p.name}`,
      `Product ID: ${p.id}`,
      `Category: ${p.category}`,
      `Price: $${p.priceCad.toFixed(2)} CAD`,
      `Description: ${p.description}`,
      `Materials: ${p.materials.join(", ")}`,
      `Colours: ${p.colors.join(", ")}`,
      `Sizes offered: ${p.sizes.join(", ")}`,
    ].join("\n"),
    source: { docId: "products", title: "Product Catalog", section: p.name },
  }));
}
