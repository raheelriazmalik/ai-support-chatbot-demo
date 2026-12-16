import { z } from "zod";
import { tenant } from "@/config/tenant";
import ordersJson from "@/data/orders.json";
import productsJson from "@/data/products.json";
import { daysBetween, shiftDates, storeToday } from "@/lib/dates";
import type { Order, Product } from "@/lib/types";

/**
 * Data access for the demo store. JSON files are imported statically so they
 * are bundled with the serverless function on Vercel, and validated so a bad
 * edit to a client's data file fails loudly instead of confusing the model.
 *
 * In a real deployment, replace these functions with calls to the client's
 * commerce platform (Shopify, WooCommerce, a Laravel API...). The tools only
 * depend on the Product and Order types.
 */
const ProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  priceCad: z.number().nonnegative(),
  description: z.string(),
  materials: z.array(z.string()),
  colors: z.array(z.string()),
  sizes: z.array(z.string()).min(1),
  stock: z.record(z.string(), z.number().int().nonnegative()),
});

const OrderSchema = z.object({
  orderNumber: z.string(),
  email: z.string(),
  placedAt: z.string(),
  status: z.enum(["processing", "shipped", "delivered", "delayed", "returned", "cancelled"]),
  shippingMethod: z.string(),
  carrier: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  estimatedDelivery: z.string().nullable(),
  deliveredAt: z.string().nullable(),
  delayReason: z.string().optional(),
  refundStatus: z.string().optional(),
  items: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      size: z.string(),
      quantity: z.number().int().positive(),
      priceCad: z.number(),
    }),
  ),
  totalCad: z.number(),
});

/** Drops keys whose value is undefined (TypeScript's inferred JSON union adds them). */
function stripUndefined(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

let products: Product[] | undefined;
let orders: { day: string; list: Order[] } | undefined;

export function getProducts(): Product[] {
  products ??= z.array(ProductSchema).parse(stripUndefined(productsJson));
  return products;
}

export function getOrders(now?: Date): Order[] {
  const day = storeToday(tenant.timeZone, now);
  if (orders?.day !== day) {
    const days = tenant.demoDataAsOf ? daysBetween(tenant.demoDataAsOf, day) : 0;
    orders = { day, list: z.array(OrderSchema).parse(JSON.parse(shiftDates(JSON.stringify(ordersJson), days))) };
  }
  return orders.list;
}
