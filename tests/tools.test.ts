import { describe, expect, it } from "vitest";
import { getOrders, getProducts } from "@/lib/data";
import { lookupOrder, normalizeOrderNumber } from "@/lib/tools/order-lookup";
import { checkStock } from "@/lib/tools/stock-check";

const orders = getOrders();
const products = getProducts();

describe("lookupOrder", () => {
  it("returns the order when order number and email both match", () => {
    const result = lookupOrder(orders, "TH-10437", "liam.oconnor@example.com");
    expect(result.found).toBe(true);
    if (result.found) {
      expect(result.order.status).toBe("shipped");
      expect(result.order.trackingNumber).toBe("PUR 3392 1187 0045");
    }
  });

  it("never returns the email address", () => {
    const result = lookupOrder(orders, "TH-10437", "liam.oconnor@example.com");
    expect(JSON.stringify(result)).not.toContain("@");
  });

  it("is case-insensitive on email and tolerant of order number formatting", () => {
    expect(lookupOrder(orders, "th 10437", "  LIAM.OCONNOR@example.com ").found).toBe(true);
    expect(lookupOrder(orders, "10437", "liam.oconnor@example.com").found).toBe(true);
  });

  it("gives the same answer for a wrong email and an unknown order", () => {
    const wrongEmail = lookupOrder(orders, "TH-10437", "someone@example.com");
    const unknown = lookupOrder(orders, "TH-99999", "liam.oconnor@example.com");
    expect(wrongEmail.found).toBe(false);
    expect(wrongEmail).toEqual(unknown);
  });

  it("rejects empty inputs", () => {
    expect(lookupOrder(orders, "", "liam.oconnor@example.com").found).toBe(false);
    expect(lookupOrder(orders, "TH-10437", "").found).toBe(false);
  });

  it("normalizes order numbers", () => {
    expect(normalizeOrderNumber("#th-10421")).toBe("TH-10421");
    expect(normalizeOrderNumber("abc")).toBe("");
  });
});

describe("checkStock", () => {
  it("reports an in-stock size", () => {
    const result = checkStock(products, "Stormline Rain Jacket", "M");
    expect(result).toMatchObject({ status: "found", size: "M", inStock: true, quantity: 12 });
  });

  it("reports an out-of-stock size and lists the sizes that are available", () => {
    const result = checkStock(products, "stormline jacket", "large");
    expect(result.status).toBe("found");
    if (result.status === "found") {
      expect(result.size).toBe("L");
      expect(result.inStock).toBe(false);
      expect(result.availableSizes).toEqual(["XS", "S", "M", "XL", "XXL"]);
    }
  });

  it("asks for a size when the product has several", () => {
    expect(checkStock(products, "Ridgeline boot").status).toBe("size_required");
  });

  it("doesn't need a size for one-size products", () => {
    expect(checkStock(products, "Daytripper 22L Pack")).toMatchObject({ status: "found", size: "One size", inStock: true });
  });

  it("flags sizes the product doesn't come in", () => {
    expect(checkStock(products, "Ridgeline Waterproof Hiking Boot", "15").status).toBe("size_not_offered");
  });

  it("doesn't invent products", () => {
    const result = checkStock(products, "Hoverboard 3000", "M");
    expect(result.status).toBe("product_not_found");
  });
});
