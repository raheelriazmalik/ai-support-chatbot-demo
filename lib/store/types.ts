export interface TranscriptEntry {
  role: "user" | "assistant";
  text: string;
  at: string;
  /** Doc titles cited in this assistant turn. */
  sources?: string[];
  /** Tools the assistant called in this turn. */
  tools?: string[];
}

export interface ConversationRecord {
  id: string;
  startedAt: string;
  updatedAt: string;
  ip: string;
  model: string;
  transcript: TranscriptEntry[];
  /** True if any turn had low retrieval confidence (a gap in the knowledge base). */
  lowConfidence: boolean;
  /** User questions the knowledge base couldn't answer: the "what to add to your docs" list. */
  unansweredQuestions: string[];
  injectionAttempts: number;
  handoffOffered: boolean;
  totalTokens: number;
}

export type HandoffReason = "low_confidence" | "user_requested" | "frustrated" | "other";

export interface HandoffRecord {
  id: string;
  conversationId: string;
  createdAt: string;
  name: string;
  email: string;
  question: string;
  reason: HandoffReason;
  status: "open" | "resolved";
}

export interface UsageStats {
  conversations: number;
  messages: number;
  handoffs: number;
  lowConfidenceConversations: number;
  injectionAttempts: number;
  totalTokens: number;
}

/**
 * Persistence for conversations and handoffs. The demo ships an in-memory
 * implementation; a Postgres/Supabase/Redis implementation only needs to
 * satisfy this interface.
 */
export interface SupportStore {
  appendTurn(input: {
    conversationId: string;
    ip: string;
    model: string;
    user: TranscriptEntry;
    assistant: TranscriptEntry;
    lowConfidence: boolean;
    injectionAttempt: boolean;
    handoffOffered: boolean;
    tokens: number;
  }): Promise<void>;
  createHandoff(input: Omit<HandoffRecord, "id" | "createdAt" | "status">): Promise<HandoffRecord>;
  listConversations(limit?: number): Promise<ConversationRecord[]>;
  listHandoffs(limit?: number): Promise<HandoffRecord[]>;
  stats(): Promise<UsageStats>;
}
