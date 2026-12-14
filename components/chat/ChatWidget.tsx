"use client";

import { useEffect, useState } from "react";
import { tenant } from "@/config/tenant";
import { ChatPanel } from "./ChatPanel";

/** Floating launcher (bottom right) that opens the chat panel. Full-screen on phones. */
export function ChatWidget() {
  const [open, setOpen] = useState(false);
  // Mount the panel on first open and keep it mounted so the conversation survives closing.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {mounted && (
        <div
          role="dialog"
          aria-label={`Chat with ${tenant.assistantName}`}
          className={`fixed inset-0 z-50 overflow-hidden bg-white shadow-2xl transition sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(640px,calc(100vh-8rem))] sm:w-[400px] sm:rounded-2xl sm:border sm:border-stone-200 ${
            open ? "visible translate-y-0 opacity-100" : "invisible translate-y-4 opacity-0"
          }`}
        >
          <ChatPanel onClose={() => setOpen(false)} />
        </div>
      )}

      <button
        onClick={() => {
          setMounted(true);
          setOpen((o) => !o);
        }}
        className={`fixed bottom-5 right-5 z-50 flex h-14 items-center gap-2 rounded-full bg-[var(--brand)] pl-4 pr-5 text-[var(--brand-text)] shadow-lg shadow-black/20 transition hover:scale-105 sm:bottom-6 sm:right-6 ${
          open ? "max-sm:hidden" : ""
        }`}
        aria-expanded={open}
        aria-label={open ? "Close chat" : `Chat with ${tenant.assistantName}`}
      >
        {open ? (
          <svg viewBox="0 0 20 20" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
            <path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
          </svg>
        )}
        <span className="text-sm font-semibold">{open ? "Close" : "Need help?"}</span>
      </button>
    </>
  );
}
