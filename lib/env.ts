// Server-side only: never import this from a client component.
import { z } from "zod";

const EnvSchema = z.object({
  /** Optional. Enables embeddings (semantic search) and OpenAI chat. */
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  /** Defaults to whichever provider has a key (OpenAI first). */
  CHAT_PROVIDER: z.enum(["openai", "anthropic"]).optional(),
  OPENAI_CHAT_MODEL: z.string().default("gpt-5.4-mini"),
  ANTHROPIC_CHAT_MODEL: z.string().default("claude-opus-5-5"),
  /** Anthropic effort level. At "low", Opus 5.5 sometimes writes its own notes into replies (see the eval). */
  ANTHROPIC_EFFORT: z.enum(["low", "medium", "high"]).default("medium"),
  EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(600),
  ADMIN_PASSWORD: z.string().optional(),
  /** Comma-separated list of sites allowed to embed the widget, e.g. https://shop.example.com */
  ALLOWED_EMBED_ORIGINS: z.string().optional(),
});

export type Env = Omit<z.infer<typeof EnvSchema>, "CHAT_PROVIDER"> & { CHAT_PROVIDER: "openai" | "anthropic" };

let cached: Env | undefined;

/** Validates environment variables on first use and fails with a clear message. */
export function getEnv(): Env {
  if (cached) return cached;
  // Treat `KEY=` (empty) in .env files the same as an unset variable.
  const raw = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined && v.trim() !== ""));
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const data = parsed.data;
  const provider = data.CHAT_PROVIDER ?? (data.OPENAI_API_KEY ? "openai" : data.ANTHROPIC_API_KEY ? "anthropic" : undefined);
  if (!provider) throw new Error("Set OPENAI_API_KEY or ANTHROPIC_API_KEY.");
  if (provider === "anthropic" && !data.ANTHROPIC_API_KEY) throw new Error("CHAT_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
  if (provider === "openai" && !data.OPENAI_API_KEY) throw new Error("CHAT_PROVIDER=openai requires OPENAI_API_KEY");
  cached = { ...data, CHAT_PROVIDER: provider };
  return cached;
}
