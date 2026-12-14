"use client";

import dynamic from "next/dynamic";

// The chat is client-only: each visitor gets a fresh conversation id generated in the browser.
const ChatPanel = dynamic(() => import("./ChatPanel").then((m) => m.ChatPanel), {
  ssr: false,
  loading: () => <div className="h-full animate-pulse bg-stone-50" />,
});

/** Chat panel inside the widget iframe. Its close button asks the host page (widget.js) to hide the frame. */
export function EmbeddedChat() {
  return <ChatPanel onClose={() => window.parent?.postMessage({ type: "support-chat:close" }, "*")} />;
}
