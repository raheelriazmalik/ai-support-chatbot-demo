import { describe, expect, it } from "vitest";
import { tenant } from "@/config/tenant";
import { getOrders } from "@/lib/data";
import { daysBetween, shiftDates, storeToday } from "@/lib/dates";

describe("store dates", () => {
  it("uses the store's time zone, not UTC", () => {
    // 03:00 UTC on the 16th is still the evening of the 15th in Vancouver.
    expect(storeToday("America/Vancouver", new Date("2026-12-16T03:00:00Z"))).toBe("2026-12-15");
  });

  it("shifts dates inside text, across month and year ends", () => {
    expect(shiftDates("Refund issued on 2026-12-30", 3)).toBe("Refund issued on 2027-01-02");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("keeps demo orders fresh: an order due the day after the snapshot is due tomorrow", () => {
    const now = new Date("2027-06-01T20:00:00Z");
    const order = getOrders(now).find((o) => o.orderNumber === "TH-10437");
    expect(tenant.demoDataAsOf).toBe("2026-12-14");
    expect(order?.estimatedDelivery).toBe("2027-06-02");
    expect(order?.trackingNumber).toBe("PUR 3392 1187 0045");
  });
});
