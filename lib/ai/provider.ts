import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { embed, embedMany, type LanguageModel } from "ai";
import { getEnv } from "@/lib/env";

/** The chat model, chosen with CHAT_PROVIDER (openai | anthropic). */
export function getChatModel(): { model: LanguageModel; id: string } {
  const env = getEnv();
  if (env.CHAT_PROVIDER === "anthropic") {
    const anthropic = createAnthropic({ apiKey: env.ANTHROPIC_API_KEY });
    return { model: anthropic(env.ANTHROPIC_CHAT_MODEL), id: `anthropic/${env.ANTHROPIC_CHAT_MODEL}` };
  }
  const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY });
  return { model: openai(env.OPENAI_CHAT_MODEL), id: `openai/${env.OPENAI_CHAT_MODEL}` };
}

function embeddingModel() {
  const env = getEnv();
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
