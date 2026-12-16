/**
 * Per-client configuration.
 *
 * Everything that changes from one business to the next lives here, so
 * onboarding a new client means editing this file and replacing the files in
 * /data, then running `npm run ingest`. No application code changes.
 */
export interface TenantConfig {
  id: string;
  businessName: string;
  assistantName: string;
  /** One sentence describing what the business sells, used in the system prompt. */
  businessDescription: string;
  /** Topics the assistant may help with. Anything else is politely declined. */
  inScopeTopics: string[];
  welcomeMessage: string;
  starterQuestions: string[];
  supportHours: string;
  /** IANA time zone of the store, used for "today" in answers. */
  timeZone: string;
  /**
   * Demo only: the date the sample orders were written for. Their dates are
   * moved forward so the demo never looks stale. Leave out for real clients.
   */
  demoDataAsOf?: string;
  currency: string;
  brand: {
    /** Tailwind-compatible CSS colour used for the widget accent. */
    primaryColor: string;
    primaryTextColor: string;
  };
  retrieval: {
    /** How many knowledge-base chunks to give the model. */
    topK: number;
    /** Embeddings mode: below this cosine similarity the answer is treated as "low confidence". */
    minScore: number;
    /** Keyword mode: below this share of the question matched, the answer is "low confidence". */
    minKeywordScore: number;
  };
  /** Which tools are enabled for this client. */
  features: {
    orderLookup: boolean;
    stockCheck: boolean;
    humanHandoff: boolean;
  };
}

export const tenant: TenantConfig = {
  id: "trailhead",
  businessName: "Trailhead Supply Co.",
  assistantName: "Juniper",
  businessDescription:
    "a Canadian online store (with a flagship store in Squamish, BC) selling hiking, camping and climbing gear",
  inScopeTopics: [
    "products, sizing, materials and stock",
    "orders, order status and tracking",
    "shipping, returns, exchanges and warranty",
    "payments, gift cards, rewards and discounts",
    "the Squamish store, rentals, repairs and trade-ins",
    "caring for outdoor gear bought from the store",
  ],
  welcomeMessage:
    "Hi! I'm Juniper, the Trailhead Supply Co. assistant. I can answer questions about our gear and policies, check stock and look up your order.",
  starterQuestions: [
    "What's your return policy?",
    "Where is my order TH-10437?",
    "Is the Stormline Rain Jacket in stock in large?",
    "Do you ship to the United States?",
  ],
  supportHours: "Monday to Friday, 8:00 a.m. to 5:00 p.m. Pacific Time",
  timeZone: "America/Vancouver",
  demoDataAsOf: "2026-12-14",
  currency: "CAD",
  brand: {
    primaryColor: "#2f5d50",
    primaryTextColor: "#ffffff",
  },
  retrieval: {
    topK: 5,
    minScore: 0.4,
    minKeywordScore: 0.5,
  },
  features: {
    orderLookup: true,
    stockCheck: true,
    humanHandoff: true,
  },
};
