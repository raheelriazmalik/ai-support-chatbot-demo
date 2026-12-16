import { tool } from "ai";
import { z } from "zod";
import type { TenantConfig } from "@/config/tenant";
import { getOrders, getProducts } from "@/lib/data";
import { lookupOrder } from "@/lib/tools/order-lookup";
import { checkStock } from "@/lib/tools/stock-check";

/**
 * The tools the model can call. Each wraps a plain, unit-tested function in
 * lib/tools so the business logic doesn't depend on the AI SDK.
 */
export function createSupportTools(tenant: TenantConfig) {
  return {
    lookupOrder: tool({
      description:
        "Look up an order's status, items, shipping method and tracking number. Requires BOTH the order number and the email address used at checkout. Ask the customer for whichever is missing before calling. Never guess either value.",
      inputSchema: z.object({
        orderNumber: z.string().min(1).describe("Order number, e.g. TH-10437"),
        email: z.string().min(3).describe("Email address used when placing the order"),
      }),
      execute: async ({ orderNumber, email }) => lookupOrder(getOrders(), orderNumber, email),
    }),

    checkStock: tool({
      description:
        "Check live stock for a product, optionally in a specific size. Use for any question about availability or stock. Product prices and sizes offered are also returned.",
      inputSchema: z.object({
        productName: z.string().min(1).describe("Product name as the customer said it, e.g. 'Stormline jacket'"),
        size: z.string().optional().describe("Size, e.g. M, L, 10, 'Regular'. Omit if the customer didn't give one."),
      }),
      execute: async ({ productName, size }) => checkStock(getProducts(), productName, size),
    }),

    offerHumanHandoff: tool({
      description: `Offer to connect the customer with the ${tenant.businessName} support team. This shows the customer a short form to leave their name, email and question. Call it when: the customer asks for a person; the customer is upset or frustrated; or you can't answer a store question from the knowledge base or tools. Don't call it for off-topic requests.`,
      inputSchema: z.object({
        reason: z.enum(["low_confidence", "user_requested", "frustrated", "other"]),
        summary: z.string().max(500).describe("The customer's question, written in the first person as the customer would write it, e.g. 'Where are your tents made?'. It prefills the form they see, so never write 'The customer wants...'."),
      }),
      execute: async ({ reason, summary }) => ({
        offered: true as const,
        reason,
        summary,
        supportHours: tenant.supportHours,
      }),
    }),
  };
}
