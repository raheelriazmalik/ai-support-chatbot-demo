import type { Order } from "@/lib/types";

export type OrderLookupResult =
  | {
      found: true;
      order: Omit<Order, "email">;
    }
  | {
      found: false;
      /** Same message whether the order doesn't exist or the email is wrong, so the tool can't be used to discover order numbers. */
      message: string;
    };

const NOT_FOUND =
  "No order matches that order number and email address. Ask the customer to double-check both (the order number looks like TH-12345 and the email must be the one used at checkout).";

export function normalizeOrderNumber(value: string): string {
  const digits = value.replace(/[^0-9]/g, "");
  return digits ? `TH-${digits}` : "";
}

/**
 * Returns order details only when BOTH the order number and the email match.
 * The email is never returned, and mismatches give the same answer as unknown orders.
 */
export function lookupOrder(orders: Order[], orderNumber: string, email: string): OrderLookupResult {
  const wanted = normalizeOrderNumber(orderNumber);
  const wantedEmail = email.trim().toLowerCase();
  if (!wanted || !wantedEmail) return { found: false, message: NOT_FOUND };

  const order = orders.find((o) => o.orderNumber === wanted && o.email.toLowerCase() === wantedEmail);
  if (!order) return { found: false, message: NOT_FOUND };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { email: _omit, ...safe } = order;
  return { found: true, order: safe };
}
