import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { demoEvents } from "../stats/demo";
import { MemoryStats } from "../stats/memory";
import { loadRevenue, loadRevenueComparison } from "./load";
import { previousRange } from "../range";
import type { RevenueStats } from "./types";

const now = new Date("2026-12-04T15:30:00Z");

describe("loadRevenue", () => {
  const stats = new MemoryStats(demoEvents("demo", now));

  it("puts a purchase next to what the buyer did before paying", async () => {
    const report = await loadRevenue(stats, "demo", resolveRange({ range: "30d" }, now), { by: "source", limit: 10, now });
    expect(report.summary.currency).toBe("USD");
    expect(report.journeys.length).toBeGreaterThan(0);
    expect(report.journeys.length).toBeLessThanOrEqual(11);
    // Demo buyers browse before they sign up and pay.
    expect(report.journeys.filter((j) => j.known).length).toBeGreaterThan(0);
    expect(report.journeys[0]!.purchase.ts >= report.journeys[1]!.purchase.ts).toBe(true);
  });

  it("attributes the net revenue it summarizes", async () => {
    const report = await loadRevenue(stats, "demo", resolveRange({ range: "30d" }, now), { by: "source", limit: 1, now });
    const total = report.attribution.reduce((sum, r) => sum + r.revenueCents, 0);
    expect(total).toBe(report.summary.netCents);
  });

  it("drills into the requested row only", async () => {
    const range = resolveRange({ range: "30d" }, now);
    const plain = await loadRevenue(stats, "demo", range, { by: "source", limit: 10, now });
    expect(plain.detail).toBeNull();
    const top = plain.attribution[0]!;
    const report = await loadRevenue(stats, "demo", range, { by: "source", limit: 10, row: top.key, now });
    expect(report.detail?.total).toEqual(top);
    expect(report.detail?.breakdowns.landing.length).toBeGreaterThan(0);
    expect(report.detail?.breakdowns.landing.length).toBeLessThanOrEqual(10);
  });

  it("is empty for a quiet range", async () => {
    const report = await loadRevenue(new MemoryStats([]), "demo", resolveRange({ range: "7d" }, now), { by: "landing", limit: 10, now });
    expect(report).toMatchObject({ journeys: [], attribution: [], summary: { currency: "", netCents: 0 } });
    const drilled = await loadRevenue(new MemoryStats([]), "demo", resolveRange({ range: "7d" }, now), { by: "landing", limit: 10, row: "/", now });
    expect(drilled.detail).toBeNull();
  });
});

describe("loadRevenueComparison", () => {
  it("queries the range and the period before it, once each", async () => {
    const memory = new MemoryStats(demoEvents("demo", now));
    const calls: string[] = [];
    const stats: Pick<RevenueStats, "revenueSummary"> = {
      revenueSummary: (siteId, range) => {
        calls.push(range.start.toISOString());
        return memory.revenueSummary(siteId, range);
      },
    };
    const range = resolveRange({ range: "30d" }, now);
    const { current, previous } = await loadRevenueComparison(stats, "demo", range, now);
    expect(calls.sort()).toEqual([range.start.toISOString(), previousRange(range, now).start.toISOString()].sort());
    expect(current).toEqual(await memory.revenueSummary("demo", range));
    expect(previous).toEqual(await memory.revenueSummary("demo", previousRange(range, now)));
  });
});
