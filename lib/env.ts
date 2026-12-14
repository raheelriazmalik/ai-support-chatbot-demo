// Server-side only: never import this from a client component.
import { z } from "zod";

const EnvSchema = z.object({
  OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY is required (used for embeddings)"),
  ANTHROPIC_API_KEY: z.string().optional(),
  CHAT_PROVIDER: z.enum(["openai", "anthropic"]).default("openai"),
  OPENAI_CHAT_MODEL: z.string().default("gpt-5.4-mini"),
  ANTHROPIC_CHAT_MODEL: z.string().default("claude-haiku-5-5"),
  EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(600),
  ADMIN_PASSWORD: z.string().optional(),
  /** Comma-separated list of sites allowed to embed the widget, e.g. https://shop.example.com */
  ALLOWED_EMBED_ORIGINS: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

/** Validates environment variables on first use and fails with a clear message. */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  if (parsed.data.CHAT_PROVIDER === "anthropic" && !parsed.data.ANTHROPIC_API_KEY) {
    throw new Error("CHAT_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
  }
  cached = parsed.data;
  return cached;
}
