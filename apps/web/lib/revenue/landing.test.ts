import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { demoEvents } from "../stats/demo";
import { MemoryStats } from "../stats/memory";
import { landedRate, landingMoney, loadLandingMoney, loadPageLandingMoney, purchaseRate } from "./landing";

describe("landingMoney", () => {
  const attribution = [
    { key: "/pricing", revenueCents: 9800, purchases: 2, customers: 2 },
    { key: "/blog/old", revenueCents: 4900, purchases: 1, customers: 1 },
  ];
  const entries = [
    { key: "/", visitors: 500, pageviews: 900 },
    { key: "/pricing", visitors: 40, pageviews: 60 },
  ];

  it("joins revenue by landing page with the visitors who landed there", () => {
    const money = landingMoney(attribution, entries);
    expect(money.get("/pricing")).toEqual({ revenueCents: 9800, purchases: 2, customers: 2, landed: 40, rate: 0.05 });
    // Bought after landing before the period: revenue, but no landing visitors to rate against.
    expect(money.get("/blog/old")).toEqual({ revenueCents: 4900, purchases: 1, customers: 1, landed: 0, rate: null });
    expect(money.get("/")).toEqual({ revenueCents: 0, purchases: 0, customers: 0, landed: 500, rate: 0 });
    expect(money.has("/nowhere")).toBe(false);
    expect(landedRate(attribution, entries)("/pricing")).toBe(0.05);
    expect(landedRate(attribution, entries)("/nowhere")).toBeNull();
  });

  it("caps the rate at everyone", () => {
    expect(purchaseRate(3, 2)).toBe(1);
    expect(purchaseRate(0, 0)).toBeNull();
  });
});

describe("loading landing money", () => {
  const now = new Date("2026-12-04T15:30:00Z");
  const store = new MemoryStats(demoEvents("demo", now));
  const range = resolveRange({ range: "30d" }, now);

  it("gives one page the same numbers as the list of every page", async () => {
    const all = await loadLandingMoney(store, "demo", range, "USD");
    const earners = [...all].filter(([, m]) => m.revenueCents > 0);
    expect(earners.length).toBeGreaterThan(0);
    for (const [path, money] of earners.slice(0, 5)) expect(await loadPageLandingMoney(store, "demo", range, path, "USD"), path).toEqual(money);
    const quiet = [...all].find(([, m]) => m.revenueCents === 0 && m.landed > 0);
    if (quiet) expect(await loadPageLandingMoney(store, "demo", range, quiet[0], "USD")).toEqual(quiet[1]);
  });
});
