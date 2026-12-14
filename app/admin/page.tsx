import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { tenant } from "@/config/tenant";
import { store, type ConversationRecord, type HandoffRecord } from "@/lib/store";

export const metadata: Metadata = {
  title: `Support dashboard | ${tenant.businessName}`,
  robots: { index: false, follow: false },
};

const REASON_LABEL: Record<HandoffRecord["reason"], string> = {
  low_confidence: "Bot couldn't answer",
  user_requested: "Asked for a person",
  frustrated: "Customer upset",
  other: "Other",
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Vancouver" });
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-stone-900">{value}</p>
      {hint && <p className="text-xs text-stone-500">{hint}</p>}
    </div>
  );
}

function Badge({ children, tone }: { children: React.ReactNode; tone: "amber" | "red" | "emerald" | "stone" }) {
  const tones = {
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-800",
    emerald: "bg-emerald-100 text-emerald-800",
    stone: "bg-stone-100 text-stone-700",
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function ConversationItem({ c }: { c: ConversationRecord }) {
  const firstQuestion = c.transcript.find((t) => t.role === "user")?.text ?? "";
  return (
    <details className="group rounded-xl border border-stone-200 bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3">
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-stone-900">{firstQuestion}</span>
        {c.handoffOffered && <Badge tone="amber">Handoff offered</Badge>}
        {c.lowConfidence && <Badge tone="stone">Knowledge gap</Badge>}
        {c.injectionAttempts > 0 && <Badge tone="red">Injection attempt</Badge>}
        <span className="text-xs text-stone-500">
          {c.transcript.length / 2} turn{c.transcript.length === 2 ? "" : "s"} · {formatTime(c.updatedAt)}
        </span>
      </summary>
      <div className="space-y-3 border-t border-stone-100 px-4 py-3">
        {c.transcript.map((t, i) => (
          <div key={i} className={t.role === "user" ? "text-right" : ""}>
            <div
              className={`inline-block max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-left text-sm ${
                t.role === "user" ? "bg-[var(--brand)] text-white" : "bg-stone-100 text-stone-800"
              }`}
            >
              {t.text || <em className="text-stone-500">(no text; tool output only)</em>}
            </div>
            {(t.sources?.length || t.tools?.length) ? (
              <p className="mt-1 text-xs text-stone-500">
                {t.tools?.length ? `Tools: ${t.tools.join(", ")}` : ""}
                {t.tools?.length && t.sources?.length ? " · " : ""}
                {t.sources?.length ? `Sources: ${t.sources.join("; ")}` : ""}
              </p>
            ) : null}
          </div>
        ))}
        <p className="text-xs text-stone-400">
          {c.model} · {c.totalTokens.toLocaleString()} tokens · conversation {c.id}
        </p>
      </div>
    </details>
  );
}

async function Dashboard() {
  await connection(); // always render with live data
  const [stats, handoffs, conversations] = await Promise.all([store.stats(), store.listHandoffs(), store.listConversations()]);
  const gaps = conversations.flatMap((c) => c.unansweredQuestions.map((q) => ({ q, at: c.updatedAt })));
  const handoffRate = stats.conversations ? Math.round((stats.handoffs / stats.conversations) * 100) : 0;

  return (
    <div className="space-y-10">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Conversations" value={stats.conversations} />
        <Stat label="Messages" value={stats.messages} />
        <Stat label="Handoffs" value={stats.handoffs} hint={`${handoffRate}% of conversations`} />
        <Stat label="Knowledge gaps" value={stats.lowConfidenceConversations} hint="conversations" />
        <Stat label="Tokens used" value={stats.totalTokens.toLocaleString()} hint={`${stats.injectionAttempts} injection attempts blocked`} />
      </section>

      <section>
        <h2 className="text-lg font-semibold text-stone-900">Handoff requests</h2>
        <p className="text-sm text-stone-500">Customers waiting for a reply from the team.</p>
        {handoffs.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">No handoffs yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-stone-200 bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-2 font-medium">When</th>
                  <th className="px-4 py-2 font-medium">Customer</th>
                  <th className="px-4 py-2 font-medium">Question</th>
                  <th className="px-4 py-2 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {handoffs.map((h) => (
                  <tr key={h.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-stone-500">{formatTime(h.createdAt)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-stone-900">{h.name}</p>
                      <a href={`mailto:${h.email}`} className="text-[var(--brand)] hover:underline">
                        {h.email}
                      </a>
                    </td>
                    <td className="max-w-md px-4 py-3 text-stone-700">{h.question}</td>
                    <td className="px-4 py-3">
                      <Badge tone={h.reason === "frustrated" ? "red" : h.reason === "low_confidence" ? "stone" : "amber"}>{REASON_LABEL[h.reason]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-stone-900">Questions the assistant couldn&apos;t answer</h2>
        <p className="text-sm text-stone-500">Add these topics to your docs and run ingest again to close the gaps.</p>
        {gaps.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">No gaps found yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
            {gaps.slice(0, 30).map((g, i) => (
              <li key={i} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                <span className="text-stone-800">{g.q}</span>
                <span className="shrink-0 text-xs text-stone-400">{formatTime(g.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-stone-900">Recent conversations</h2>
        <p className="text-sm text-stone-500">Click a conversation to read the transcript.</p>
        <div className="mt-4 space-y-2">
          {conversations.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">No conversations yet.</p>
          ) : (
            conversations.map((c) => <ConversationItem key={c.id} c={c} />)
          )}
        </div>
      </section>
    </div>
  );
}

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-stone-500">{tenant.businessName}</p>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Support dashboard</h1>
        </div>
        <Link href="/" className="text-sm text-[var(--brand)] hover:underline">
          ← Back to store
        </Link>
      </div>
      <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Demo storage is in memory: data resets when the server restarts and isn&apos;t shared between serverless instances. Connect Postgres or
        Redis for production (see README).
      </div>
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}
