import { randomUUID } from "node:crypto";
import type { ConversationRecord, HandoffRecord, SupportStore } from "./types";

const MAX_CONVERSATIONS = 200;
const MAX_HANDOFFS = 500;

/**
 * In-memory store. Data is lost on restart/redeploy and isn't shared between
 * serverless instances. Fine for a demo; see README for production options.
 */
export function createMemoryStore(): SupportStore {
  const conversations = new Map<string, ConversationRecord>();
  const handoffs: HandoffRecord[] = [];

  return {
    async appendTurn(input) {
      const now = new Date().toISOString();
      const existing = conversations.get(input.conversationId);
      const record: ConversationRecord = existing ?? {
        id: input.conversationId,
        startedAt: now,
        updatedAt: now,
        ip: input.ip,
        model: input.model,
        transcript: [],
        lowConfidence: false,
        unansweredQuestions: [],
        injectionAttempts: 0,
        handoffOffered: false,
        totalTokens: 0,
      };
      record.updatedAt = now;
      record.model = input.model;
      record.transcript.push(input.user, input.assistant);
      if (input.lowConfidence) {
        record.lowConfidence = true;
        record.unansweredQuestions.push(input.user.text);
      }
      if (input.injectionAttempt) record.injectionAttempts += 1;
      if (input.handoffOffered) record.handoffOffered = true;
      record.totalTokens += input.tokens;

      // Re-insert so the Map's order is most-recently-updated last.
      conversations.delete(record.id);
      conversations.set(record.id, record);
      if (conversations.size > MAX_CONVERSATIONS) {
        const oldest = conversations.keys().next().value;
        if (oldest) conversations.delete(oldest);
      }
    },

    async createHandoff(input) {
      const record: HandoffRecord = { ...input, id: randomUUID(), createdAt: new Date().toISOString(), status: "open" };
      handoffs.unshift(record);
      if (handoffs.length > MAX_HANDOFFS) handoffs.pop();
      return record;
    },

    async listConversations(limit = 50) {
      return [...conversations.values()].reverse().slice(0, limit);
    },

    async listHandoffs(limit = 100) {
      return handoffs.slice(0, limit);
    },

    async stats() {
      const all = [...conversations.values()];
      return {
        conversations: all.length,
        messages: all.reduce((n, c) => n + c.transcript.length, 0),
        handoffs: handoffs.length,
        lowConfidenceConversations: all.filter((c) => c.lowConfidence).length,
        injectionAttempts: all.reduce((n, c) => n + c.injectionAttempts, 0),
        totalTokens: all.reduce((n, c) => n + c.totalTokens, 0),
      };
    },
  };
}
