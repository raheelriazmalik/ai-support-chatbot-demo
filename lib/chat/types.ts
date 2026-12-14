import type { InferUITools, UIMessage } from "ai";
import type { createSupportTools } from "./tools";

/** A source chip shown under an answer. */
export interface SourceChip {
  id: string;
  /** e.g. "Returns Policy" or "Order TH-10437" */
  label: string;
  /** e.g. "Return window" */
  detail?: string;
}

export type SupportDataParts = {
  sources: { sources: SourceChip[] };
};

export type SupportTools = InferUITools<ReturnType<typeof createSupportTools>>;

export type SupportUIMessage = UIMessage<never, SupportDataParts, SupportTools>;
