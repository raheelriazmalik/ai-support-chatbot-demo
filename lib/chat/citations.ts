/** Citation markers like [1] or [1, 3] that the model adds after facts. Safe to import in client code. */
export const CITATION_RE = /\s?\[(\d+(?:\s*,\s*\d+)*)\]/g;

export function stripCitations(text: string): string {
  return text.replace(CITATION_RE, "");
}
