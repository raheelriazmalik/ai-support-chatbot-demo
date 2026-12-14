import { z } from "zod";
import { getEnv } from "@/lib/env";
import { isOriginAllowed } from "@/lib/guardrails/origin";
import { createRateLimiter, getClientIp } from "@/lib/guardrails/rate-limit";
import { notifyTeam } from "@/lib/notify";
import { store } from "@/lib/store";


const HandoffSchema = z.object({
  conversationId: z.string().min(1).max(100),
  name: z.string().trim().min(1, "Please enter your name").max(100),
  email: z.email("Please enter a valid email").max(200),
  question: z.string().trim().min(3, "Please describe what you need").max(2000),
  reason: z.enum(["low_confidence", "user_requested", "frustrated", "other"]).default("other"),
});

const limiter = createRateLimiter({ max: 5, windowMs: 60 * 60 * 1000 });

export async function POST(req: Request) {
  const env = getEnv();
  if (!isOriginAllowed(req.headers, env.ALLOWED_EMBED_ORIGINS)) {
    return Response.json({ error: "This site isn't allowed to use the assistant." }, { status: 403 });
  }
  if (!limiter.check(getClientIp(req.headers)).allowed) {
    return Response.json({ error: "Too many requests. Please try again later." }, { status: 429 });
  }

  const parsed = HandoffSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }

  const handoff = await store.createHandoff(parsed.data);
  await notifyTeam(handoff).catch((error) => console.error("[handoff] notification failed", error));
  return Response.json({ ok: true, id: handoff.id });
}
