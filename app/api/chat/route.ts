import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  isTextUIPart,
  isToolUIPart,
  streamText,
  toUIMessageStream,
} from "ai";
import { z } from "zod";
import { tenant } from "@/config/tenant";
import { embeddingsAvailable, embedText, getChatModel } from "@/lib/ai/provider";
import { collectSources, MAX_MESSAGE_CHARS, prepareChat, sanitizeHistory, stripCitations } from "@/lib/chat/engine";
import { createSupportTools } from "@/lib/chat/tools";
import type { SupportUIMessage } from "@/lib/chat/types";
import { getEnv } from "@/lib/env";
import { createRateLimiter, getClientIp, type RateLimiter } from "@/lib/guardrails/rate-limit";
import { isOriginAllowed } from "@/lib/guardrails/origin";
import { loadIndex } from "@/lib/rag/index-store";
import { store } from "@/lib/store";

export const maxDuration = 30;

const BodySchema = z.object({
  id: z.string().min(1).max(100),
  messages: z
    .array(
      z.object({
        role: z.string(),
        parts: z.array(z.object({ type: z.string(), text: z.string().optional() }).passthrough()).optional(),
      }),
    )
    .min(1)
    .max(60),
});

let limiter: RateLimiter | undefined;
function getLimiter(): RateLimiter {
  const env = getEnv();
  limiter ??= createRateLimiter({ max: env.RATE_LIMIT_MAX, windowMs: env.RATE_LIMIT_WINDOW_SECONDS * 1000 });
  return limiter;
}

function jsonError(status: number, message: string, headers?: Record<string, string>) {
  return Response.json({ error: message }, { status, headers });
}

export async function POST(req: Request) {
  let env;
  try {
    env = getEnv();
  } catch (error) {
    console.error(error);
    return jsonError(500, "The assistant isn't configured yet. Please try again later.");
  }

  if (!isOriginAllowed(req.headers, env.ALLOWED_EMBED_ORIGINS)) {
    return jsonError(403, "This site isn't allowed to use the assistant.");
  }

  const ip = getClientIp(req.headers);
  const rate = getLimiter().check(ip);
  if (!rate.allowed) {
    return jsonError(429, `You're sending messages too quickly. Please try again in ${Math.ceil(rate.retryAfterSeconds / 60)} minute(s).`, {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid request.");

  const history = sanitizeHistory(parsed.data.messages);
  const latest = history.at(-1);
  if (!latest || latest.role !== "user") return jsonError(400, "Please type a message.");
  if (latest.text.length > MAX_MESSAGE_CHARS) {
    return jsonError(400, `Please keep messages under ${MAX_MESSAGE_CHARS} characters.`);
  }

  let prepared;
  try {
    prepared = await prepareChat({ history, tenant, index: await loadIndex(), embed: embeddingsAvailable() ? embedText : undefined });
  } catch (error) {
    console.error("[chat] prepare failed", error);
    return jsonError(503, "The assistant is temporarily unavailable. Please try again in a moment.");
  }

  const { model, id: modelId, settings } = getChatModel();
  const conversationId = parsed.data.id;

  const stream = createUIMessageStream<SupportUIMessage>({
    execute: ({ writer }) => {
      writer.write({ type: "start" });

      const result = streamText({
        model,
        instructions: prepared.instructions,
        messages: prepared.messages,
        tools: createSupportTools(tenant),
        stopWhen: isStepCount(4),
        ...settings,
      });

      writer.merge(
        toUIMessageStream({
          stream: result.stream,
          sendStart: false,
          sendFinish: false,
          onEnd: async ({ responseMessage }) => {
            const text = responseMessage.parts.filter(isTextUIPart).map((p) => p.text).join("");
            const toolCalls = responseMessage.parts
              .filter(isToolUIPart)
              .filter((p) => p.state === "output-available")
              .map((p) => ({ toolName: p.type.replace(/^tool-/, ""), input: p.input, output: p.output }));

            const sources = collectSources(text, prepared.retrieval, toolCalls);
            if (sources.length) writer.write({ type: "data-sources", data: { sources } });
            writer.write({ type: "finish" });

            const usage = await Promise.resolve(result.totalUsage).catch(() => undefined);
            const now = new Date().toISOString();
            await store
              .appendTurn({
                conversationId,
                ip,
                model: modelId,
                user: { role: "user", text: prepared.latestUserText, at: now },
                assistant: {
                  role: "assistant",
                  text: stripCitations(text),
                  at: now,
                  sources: sources.map((s) => (s.detail ? `${s.label} › ${s.detail}` : s.label)),
                  tools: toolCalls.map((t) => t.toolName),
                },
                lowConfidence: !prepared.retrieval.confident && toolCalls.length === 0,
                injectionAttempt: prepared.signals.injectionAttempt,
                handoffOffered: toolCalls.some((t) => t.toolName === "offerHumanHandoff"),
                tokens: usage?.totalTokens ?? 0,
              })
              .catch((error) => console.error("[chat] failed to log conversation", error));
          },
        }),
      );
    },
    onError: (error) => {
      console.error("[chat] stream error", error);
      return "Sorry, something went wrong on our side. Please try again.";
    },
  });

  return createUIMessageStreamResponse({
    stream,
    headers: { "X-RateLimit-Remaining": String(rate.remaining) },
  });
}
