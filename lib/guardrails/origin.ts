/**
 * Allows requests from the app itself and from origins listed in
 * ALLOWED_EMBED_ORIGINS. Browsers always send Origin on cross-site POSTs, so
 * this stops other websites from embedding the assistant on your API bill.
 * (Non-browser clients can forge the header; the rate limiter covers them.)
 */
export function isOriginAllowed(headers: Headers, allowList: string | undefined): boolean {
  const origin = headers.get("origin");
  if (!origin) return true; // same-origin GETs, server-to-server, curl

  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  try {
    if (host && new URL(origin).host === host) return true;
  } catch {
    return false;
  }

  if (!allowList?.trim()) return true; // demo mode: any origin
  const allowed = allowList.split(",").map((o) => o.trim().replace(/\/$/, ""));
  return allowed.includes(origin.replace(/\/$/, ""));
}
