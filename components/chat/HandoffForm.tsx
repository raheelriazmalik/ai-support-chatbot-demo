"use client";

import { useState, type FormEvent } from "react";
import type { HandoffReason } from "@/lib/store/types";

interface Props {
  conversationId: string;
  reason: HandoffReason;
  summary: string;
  supportHours: string;
}

type Status = { state: "idle" } | { state: "sending" } | { state: "sent" } | { state: "error"; message: string };

export function HandoffForm({ conversationId, reason, summary, supportHours }: Props) {
  const [status, setStatus] = useState<Status>({ state: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatus({ state: "sending" });
    try {
      const res = await fetch("/api/handoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          reason,
          name: form.get("name"),
          email: form.get("email"),
          question: form.get("question"),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Something went wrong.");
      setStatus({ state: "sent" });
    } catch (error) {
      setStatus({ state: "error", message: error instanceof Error ? error.message : "Something went wrong." });
    }
  }

  if (status.state === "sent") {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
        <p className="font-medium">Thanks, your message is with our team.</p>
        <p className="mt-0.5 text-emerald-800">We&apos;ll reply by email within 1 business day ({supportHours}).</p>
      </div>
    );
  }

  const input =
    "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20";

  return (
    <form onSubmit={onSubmit} className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
      <p className="text-sm font-medium text-stone-800">Talk to our team</p>
      <label className="sr-only" htmlFor={`name-${conversationId}`}>Name</label>
      <input id={`name-${conversationId}`} name="name" required maxLength={100} placeholder="Your name" autoComplete="name" className={input} />
      <label className="sr-only" htmlFor={`email-${conversationId}`}>Email</label>
      <input id={`email-${conversationId}`} name="email" type="email" required maxLength={200} placeholder="Email address" autoComplete="email" className={input} />
      <label className="sr-only" htmlFor={`q-${conversationId}`}>Your question</label>
      <textarea id={`q-${conversationId}`} name="question" required minLength={3} maxLength={2000} rows={3} defaultValue={summary} className={`${input} resize-none`} />
      {status.state === "error" && (
        <p className="text-xs text-red-600" role="alert">
          {status.message}
        </p>
      )}
      <button
        type="submit"
        disabled={status.state === "sending"}
        className="w-full rounded-lg bg-[var(--brand)] px-3 py-2 text-sm font-medium text-[var(--brand-text)] transition hover:opacity-90 disabled:opacity-60"
      >
        {status.state === "sending" ? "Sending…" : "Send to the team"}
      </button>
    </form>
  );
}
