/**
 * Sliding-window rate limiter keyed by IP.
 *
 * In-memory, so each serverless instance keeps its own counters. That is good
 * enough to stop a public demo from burning the API key; for production, use
 * the same interface backed by Upstash Redis or Vercel KV.
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** Seconds until the next request will be allowed (0 when allowed). */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string, now?: number): RateLimitResult;
}

export function createRateLimiter(options: { max: number; windowMs: number }): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    check(key, now = Date.now()) {
      const windowStart = now - options.windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > windowStart);

      if (recent.length >= options.max) {
        hits.set(key, recent);
        const retryAfterMs = recent[0] + options.windowMs - now;
        return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
      }

      recent.push(now);
      hits.set(key, recent);

      // Occasionally drop keys with no recent hits so memory stays bounded.
      if (hits.size > 5000) {
        for (const [k, times] of hits) if (times.every((t) => t <= windowStart)) hits.delete(k);
      }
      return { allowed: true, remaining: options.max - recent.length, retryAfterSeconds: 0 };
    },
  };
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip") ?? "unknown";
}
