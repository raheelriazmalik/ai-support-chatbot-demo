"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { tenant } from "@/config/tenant";
import type { SourceChip, SupportUIMessage } from "@/lib/chat/types";
import { HandoffForm } from "./HandoffForm";
import { RichText } from "./RichText";
import { SourceChips } from "./SourceChips";

const MAX_CHARS = 1000;

const TOOL_LABELS: Record<string, string> = {
  "tool-lookupOrder": "Looking up your order…",
  "tool-checkStock": "Checking live stock…",
  "tool-offerHumanHandoff": "Getting the team…",
};

/** Turns a failed request into a sentence a customer can read. */
function friendlyError(error: Error): string {
  try {
    const parsed = JSON.parse(error.message) as { error?: string };
    if (parsed.error) return parsed.error;
  } catch {
    // not JSON
  }
  return "Sorry, I couldn't reach the assistant. Please try again.";
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1" aria-label="Assistant is typing">
      {[0, 150, 300].map((d) => (
        <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-stone-400" style={{ animationDelay: `${d}ms` }} />
      ))}
    </span>
  );
}

function AssistantMessage({ message, conversationId }: { message: SupportUIMessage; conversationId: string }) {
  // Shown once, below the reply that introduces it.
  const handoff = message.parts.find((p) => p.type === "tool-offerHumanHandoff" && p.state === "output-available");
  const sources: SourceChip[] = message.parts.flatMap((p) => (p.type === "data-sources" ? p.data.sources : []));
  return (
    <div className="flex max-w-[88%] flex-col gap-2">
      {message.parts.map((part, i) => {
        const key = `${message.id}-${i}`;
        if (part.type === "text" && part.text.trim()) {
          return (
            <div key={key} className="rounded-2xl rounded-tl-sm bg-stone-100 px-3.5 py-2.5 text-sm leading-relaxed text-stone-800">
              <RichText text={part.text} />
            </div>
          );
        }
        if (part.type.startsWith("tool-") && "state" in part && (part.state === "input-streaming" || part.state === "input-available")) {
          return (
            <p key={key} className="flex items-center gap-2 text-xs text-stone-500">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-stone-300 border-t-[var(--brand)]" />
              {TOOL_LABELS[part.type] ?? "Working…"}
            </p>
          );
        }
        return null;
      })}
      {handoff?.type === "tool-offerHumanHandoff" && handoff.state === "output-available" && (
        <HandoffForm
          conversationId={conversationId}
          reason={handoff.output.reason}
          summary={handoff.output.summary}
          supportHours={handoff.output.supportHours}
        />
      )}
      <SourceChips sources={sources} />
    </div>
  );
}

export function ChatPanel({ onClose }: { onClose?: () => void }) {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  /** Follow new text only while the customer is at the bottom, so scrolling up to reread works. */
  const followRef = useRef(true);
  const lastTopRef = useRef(0);
  const { id, messages, sendMessage, status, error, clearError } = useChat<SupportUIMessage>({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    if (followRef.current) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, status]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    if (error) clearError();
    followRef.current = true;
    sendMessage({ text: trimmed.slice(0, MAX_CHARS) });
    setInput("");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  }

  const last = messages.at(-1);
  const waitingForFirstToken = status === "submitted" || (status === "streaming" && last?.role === "user");

  return (
    <div className="flex h-full flex-col bg-white">
      <header className="flex items-center gap-3 bg-[var(--brand)] px-4 py-3 text-[var(--brand-text)]">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-lg" aria-hidden>
          ⛰
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{tenant.assistantName}</p>
          <p className="text-xs leading-tight opacity-80">{tenant.businessName} · AI assistant</p>
        </div>
        {onClose && (
          <button onClick={onClose} className="rounded-full p-1.5 transition hover:bg-white/15" aria-label="Close chat">
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </header>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          // Only an upward scroll is the customer's doing; content growing below is not.
          if (el.scrollTop < lastTopRef.current) followRef.current = false;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) followRef.current = true;
          lastTopRef.current = el.scrollTop;
        }}
        className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
        aria-live="polite"
      >
        <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-stone-100 px-3.5 py-2.5 text-sm leading-relaxed text-stone-800">
          {tenant.welcomeMessage}
        </div>

        {messages.length === 0 && (
          <div className="flex flex-col items-start gap-2 pt-1">
            <p className="text-xs font-medium text-stone-500">Try asking:</p>
            {tenant.starterQuestions.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                className="rounded-full border border-[var(--brand)]/30 bg-white px-3 py-1.5 text-left text-sm text-[var(--brand)] transition hover:bg-[var(--brand)]/5"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-[var(--brand)] px-3.5 py-2.5 text-sm text-[var(--brand-text)]">
                {m.parts.map((p) => (p.type === "text" ? p.text : "")).join("")}
              </div>
            </div>
          ) : (
            <AssistantMessage key={m.id} message={m} conversationId={id} />
          ),
        )}

        {waitingForFirstToken && (
          <div className="w-fit rounded-2xl rounded-tl-sm bg-stone-100 px-3.5 py-3">
            <TypingDots />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {friendlyError(error)}
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="border-t border-stone-200 p-3">
        <div className="flex items-end gap-2 rounded-2xl border border-stone-300 bg-white px-3 py-2 focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/15">
          <label htmlFor="chat-input" className="sr-only">
            Message
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            rows={1}
            value={input}
            maxLength={MAX_CHARS}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask about orders, gear or policies…"
            className="max-h-28 flex-1 resize-none bg-transparent py-1 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand)] text-[var(--brand-text)] transition hover:opacity-90 disabled:opacity-40"
            aria-label="Send message"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
              <path d="M3.4 16.6 18 10 3.4 3.4l.1 5.1L13 10l-9.5 1.5z" />
            </svg>
          </button>
        </div>
        <p className="mt-1.5 text-center text-[10px] text-stone-400">
          AI answers come from {tenant.businessName}&apos;s own policies and data. Ask for a person any time.
        </p>
      </form>
    </div>
  );
}
