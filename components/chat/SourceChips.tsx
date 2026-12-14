import type { SourceChip } from "@/lib/chat/types";

export function SourceChips({ sources }: { sources: SourceChip[] }) {
  if (!sources.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Sources">
      <span className="text-[11px] font-medium uppercase tracking-wide text-stone-400">Sources</span>
      {sources.map((s) => (
        <span
          key={s.id}
          title={s.detail ? `${s.label} › ${s.detail}` : s.label}
          className="inline-flex max-w-full items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[11px] text-stone-600"
        >
          <svg aria-hidden viewBox="0 0 16 16" className="h-3 w-3 shrink-0 fill-current opacity-60">
            <path d="M4 1.5h5.5L13 5v9.5H4z" fillOpacity=".25" />
            <path d="M9.5 1.5V5H13" fill="none" stroke="currentColor" />
          </svg>
          <span className="truncate">
            {s.label}
            {s.detail && <span className="text-stone-400"> · {s.detail}</span>}
          </span>
        </span>
      ))}
    </div>
  );
}
