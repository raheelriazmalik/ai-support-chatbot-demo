import { EmbeddedChat } from "@/components/chat/EmbeddedChat";

/**
 * The chat panel on its own, loaded in an iframe by public/widget.js so any
 * website can add the assistant with one <script> tag.
 */
export default function EmbedPage() {
  return (
    <main className="h-dvh">
      <EmbeddedChat />
    </main>
  );
}
