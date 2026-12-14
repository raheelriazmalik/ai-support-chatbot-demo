import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { embed, embedMany, type LanguageModel } from "ai";
import { getEnv } from "@/lib/env";

/** Generation settings that differ per provider; spread into streamText/generateText. */
export interface ChatSettings {
  maxOutputTokens: number;
  temperature?: number;
  providerOptions?: { anthropic: { effort: "low" | "medium" | "high" } };
}

/** The chat model, chosen with CHAT_PROVIDER (openai | anthropic). */
export function getChatModel(): { model: LanguageModel; id: string; settings: ChatSettings } {
  const env = getEnv();
  if (env.CHAT_PROVIDER === "anthropic") {
    const anthropic = createAnthropic({ apiKey: env.ANTHROPIC_API_KEY });
    return {
      model: anthropic(env.ANTHROPIC_CHAT_MODEL),
      id: `anthropic/${env.ANTHROPIC_CHAT_MODEL}`,
      // Current Claude models think adaptively and don't accept temperature.
      // Thinking shares the output budget, so it is larger than OpenAI's.
      settings: { maxOutputTokens: 4000, providerOptions: { anthropic: { effort: env.ANTHROPIC_EFFORT } } },
    };
  }
  const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY });
  return {
    model: openai(env.OPENAI_CHAT_MODEL),
    id: `openai/${env.OPENAI_CHAT_MODEL}`,
    settings: { maxOutputTokens: 700, temperature: 0.2 },
  };
}

/** True when an OpenAI key is set, so the knowledge base can use embeddings. */
export function embeddingsAvailable(): boolean {
  // Reads the variable directly so keyword-mode ingest works with no keys at all.
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

function embeddingModel() {
  const env = getEnv();
  if (!env.OPENAI_API_KEY) throw new Error("Embeddings need OPENAI_API_KEY.");
  return createOpenAI({ apiKey: env.OPENAI_API_KEY }).embedding(env.EMBEDDING_MODEL);
}

/** Embeds one piece of text (used at query time). */
export async function embedText(text: string): Promise<number[]> {
  const { embedding } = await embed({ model: embeddingModel(), value: text });
  return embedding;
}

/** Embeds many texts in batches (used by the ingest script). */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  const { embeddings } = await embedMany({ model: embeddingModel(), values: texts });
  return embeddings;
}
