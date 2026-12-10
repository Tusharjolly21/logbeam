import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { demoEvents } from "../stats/demo";
import { MemoryStats } from "../stats/memory";
import { chartRevenue, loadChartPurchases, revenueBuckets, type ChartPurchase } from "./chart";

const buy = (ts: string, amountCents: number, cameFrom = ""): ChartPurchase => ({ ts, amountCents, customer: `c-${ts}`, cameFrom });
const days = ["2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z", "2026-12-03T00:00:00Z"];

describe("revenueBuckets", () => {
  it("puts each purchase in the bucket it falls in and sums it, biggest purchase first", () => {
    const buckets = revenueBuckets(days, [buy("2026-12-01T09:00:00Z", 500, "t.co"), buy("2026-12-01T23:59:59Z", 1500, "google.com"), buy("2026-12-03T10:00:00Z", 900)]);
    expect(buckets.map((b) => b.cents)).toEqual([2000, 0, 900]);
    expect(buckets[0]!.purchases.map((p) => p.cameFrom)).toEqual(["google.com", "t.co"]);
  });

  it("counts a purchase at a bucket's first moment in that bucket and skips one before the first", () => {
    const buckets = revenueBuckets(days, [buy("2026-12-02T00:00:00Z", 100), buy("2026-11-30T23:00:00Z", 100)]);
    expect(buckets.map((b) => b.cents)).toEqual([0, 100, 0]);
  });

  it("is null when there is nothing to draw", () => {
    expect(chartRevenue(days, "USD", { purchases: [], partial: false })).toBeNull();
    expect(chartRevenue(days, "", { purchases: [buy(days[0]!, 1)], partial: false })).toBeNull();
  });
});

describe("loadChartPurchases", () => {
  it("reads paid purchases in the currency with where each buyer came from", async () => {
    const now = new Date("2026-12-04T15:30:00Z");
    const stats = new MemoryStats(demoEvents("demo", now));
    const range = resolveRange({ range: "30d" }, now);
    const summary = await stats.revenueSummary("demo", range);
    const { purchases, partial } = await loadChartPurchases(stats, "demo", range, summary.currency);
    expect(partial).toBe(false);
    expect(purchases.length).toBeGreaterThan(0);
    expect(purchases.every((p) => p.amountCents > 0)).toBe(true);
    expect(purchases.some((p) => p.cameFrom !== "")).toBe(true);
    expect(purchases.reduce((n, p) => n + p.amountCents, 0)).toBe(summary.grossCents);
    expect((await loadChartPurchases(stats, "demo", range, "XYZ")).purchases).toEqual([]);
  });
});
