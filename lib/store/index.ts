import { createMemoryStore } from "./memory-store";
import type { SupportStore } from "./types";

// Keep one instance across hot reloads in development.
const globalForStore = globalThis as unknown as { __supportStore?: SupportStore };

/** Swap createMemoryStore() for a database-backed store here. */
export const store: SupportStore = globalForStore.__supportStore ?? createMemoryStore();
globalForStore.__supportStore = store;

export type * from "./types";
