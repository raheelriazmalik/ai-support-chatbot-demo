import type { ModelMessage } from "ai";
import type { TenantConfig } from "@/config/tenant";
import { classifyMessage, type MessageSignals } from "@/lib/guardrails/classify";
import { retrieve, type EmbedFn } from "@/lib/rag/retrieve";
import type { KnowledgeIndex, RetrievalResult } from "@/lib/types";
import { CITATION_RE } from "./citations";
import { buildSystemPrompt } from "./system-prompt";

export { stripCitations } from "./citations";
import type { SourceChip } from "./types";

export const MAX_MESSAGE_CHARS = 1000;
const MAX_HISTORY_MESSAGES = 12;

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

  // Short follow-ups ("what about in large?") retrieve better with the previous question attached.
  const userTurns = history.filter((m) => m.role === "user");
  const query = latest.text.length < 60 && userTurns.length > 1 ? `${userTurns.at(-2)!.text}\n${latest.text}` : latest.text;

  const retrieval = await retrieve(query, { index, embed }, tenant.retrieval);
  const signals = classifyMessage(latest.text);
  const today = (params.now ?? new Date()).toISOString().slice(0, 10);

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
