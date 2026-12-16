import type { ModelMessage } from "ai";
import type { TenantConfig } from "@/config/tenant";
import { storeToday } from "@/lib/dates";
import { classifyMessage, type MessageSignals } from "@/lib/guardrails/classify";
import { retrieve, type EmbedFn } from "@/lib/rag/retrieve";
import type { KnowledgeIndex, RetrievalResult } from "@/lib/types";
import { CITATION_RE } from "./citations";
import { buildSystemPrompt } from "./system-prompt";

export { stripCitations } from "./citations";
import type { SourceChip } from "./types";

export const MAX_MESSAGE_CHARS = 1000;
const MAX_HISTORY_MESSAGES = 12;
const SHORT_MESSAGE_CHARS = 60;

export interface SimpleMessage {
  role: "user" | "assistant";
  text: string;
}

/** Minimal shape of a UI message from the client. Anything else is ignored. */
export interface IncomingMessage {
  role: string;
  parts?: Array<{ type: string; text?: string }>;
}

/**
 * Keeps only the plain text of the recent conversation. Tool calls and data
 * parts sent by the browser are dropped, so a tampered client can't inject
 * fake tool results (e.g. a made-up order) into the model's context.
 */
export function sanitizeHistory(messages: IncomingMessage[]): SimpleMessage[] {
  return messages
    .filter((m): m is IncomingMessage & { role: "user" | "assistant" } => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role,
      text: (m.parts ?? [])
        .filter((p) => p.type === "text" && typeof p.text === "string")
        .map((p) => p.text as string)
        .join("\n")
        .trim()
        .slice(0, MAX_MESSAGE_CHARS * 2),
    }))
    .filter((m) => m.text.length > 0)
    .slice(-MAX_HISTORY_MESSAGES);
}

/**
 * Short follow-ups ("what about in large?") need the previous question's
 * sources too. The new message always ranks first and sets the confidence, so
 * a change of topic isn't drowned out by the old one.
 */
export function mergeRetrieval(current: RetrievalResult, earlier: RetrievalResult, topK: number): RetrievalResult {
  const own = current.chunks.slice(0, Math.max(topK - 2, 1));
  const seen = new Set(own.map((c) => c.id));
  const rest = [...earlier.chunks.slice(0, 2), ...current.chunks.slice(own.length), ...earlier.chunks.slice(2)].filter(
    (c) => !seen.has(c.id) && seen.add(c.id),
  );
  return { ...current, chunks: [...own, ...rest].slice(0, topK) };
}

export interface PreparedChat {
  instructions: string;
  messages: ModelMessage[];
  retrieval: RetrievalResult;
  signals: MessageSignals;
  latestUserText: string;
}

/**
 * Everything that happens before the model is called: guardrail checks,
 * retrieval and prompt assembly. Shared by the API route and the eval script
 * so the eval tests exactly what production runs.
 */
export async function prepareChat(params: {
  history: SimpleMessage[];
  tenant: TenantConfig;
  index: KnowledgeIndex;
  /** Needed only when the index was built with embeddings. */
  embed?: EmbedFn;
  now?: Date;
}): Promise<PreparedChat> {
  const { history, tenant, index, embed } = params;
  const latest = history.at(-1);
  if (!latest || latest.role !== "user") throw new Error("The last message must be from the user.");

  const previous = history.filter((m) => m.role === "user").at(-2);
  const search = (query: string) => retrieve(query, { index, embed }, tenant.retrieval);
  const isShort = latest.text.length < SHORT_MESSAGE_CHARS;
  const [current, earlier] = await Promise.all([search(latest.text), isShort && previous ? search(previous.text) : undefined]);
  const retrieval = earlier ? mergeRetrieval(current, earlier, tenant.retrieval.topK) : current;
  const signals = classifyMessage(latest.text);
  const today = storeToday(tenant.timeZone, params.now);

  return {
    instructions: buildSystemPrompt({ tenant, retrieval, signals, today }),
    messages: history.map((m) => ({ role: m.role, content: m.text })),
    retrieval,
    signals,
    latestUserText: latest.text,
  };
}


interface ToolCallSummary {
  toolName: string;
  input: unknown;
  output: unknown;
}

/**
 * True when the assistant handed off because it had no answer. These turns feed
 * the admin "couldn't answer" list. Weak retrieval alone isn't enough: off-topic
 * questions and order lookups score low too.
 */
export function isKnowledgeGap(toolCalls: ToolCallSummary[]): boolean {
  return toolCalls.some(
    (c) => c.toolName === "offerHumanHandoff" && (c.output as { reason?: string } | undefined)?.reason === "low_confidence",
  );
}

/**
 * Builds the source chips for one answer: the knowledge-base documents the
 * model actually cited, plus the live data the tools returned.
 */
export function collectSources(text: string, retrieval: RetrievalResult, toolCalls: ToolCallSummary[]): SourceChip[] {
  const chips = new Map<string, SourceChip>();

  for (const match of text.matchAll(CITATION_RE)) {
    for (const n of match[1].split(",").map((s) => Number(s.trim()))) {
      const chunk = retrieval.chunks[n - 1];
      if (!chunk) continue;
      const id = `${chunk.source.docId}:${chunk.source.section}`;
      chips.set(id, { id, label: chunk.source.title, detail: chunk.source.section });
    }
  }

  for (const call of toolCalls) {
    const output = call.output as Record<string, unknown> | undefined;
    if (call.toolName === "lookupOrder" && output?.found === true) {
      const order = output.order as { orderNumber: string };
      chips.set(`order:${order.orderNumber}`, { id: `order:${order.orderNumber}`, label: `Order ${order.orderNumber}`, detail: "Live order data" });
    }
    if (call.toolName === "checkStock" && output && output.status !== "product_not_found") {
      const product = output.product as { name: string };
      chips.set(`stock:${product.name}`, { id: `stock:${product.name}`, label: "Live inventory", detail: product.name });
    }
  }

  return [...chips.values()];
}
