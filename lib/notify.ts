import type { HandoffRecord } from "@/lib/store";

/**
 * Tells the support team about a new handoff. Set HANDOFF_WEBHOOK_URL to a
 * Slack incoming webhook (or Zapier/Make/n8n) to get notified in real time;
 * otherwise the handoff is only logged and shown on /admin.
 */
export async function notifyTeam(handoff: HandoffRecord): Promise<void> {
  const url = process.env.HANDOFF_WEBHOOK_URL;
  const summary = `New support handoff (${handoff.reason.replace("_", " ")}) from ${handoff.name} <${handoff.email}>: ${handoff.question}`;

  if (!url) {
    console.info(`[handoff] ${summary}`);
    return;
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: summary, handoff }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Webhook responded ${res.status}`);
}
