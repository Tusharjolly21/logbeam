import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { demoEvents } from "../stats/demo";
import { MemoryStats } from "../stats/memory";
import { buyerInsights, loadBuyerInsights, MIN_RATE_VISITORS, type InsightInput } from "./insights";
import type { PurchaseRow, VisitorEvent } from "./types";

const purchase = (visitorId: string, ts: string, amountCents: number, currency = "USD"): PurchaseRow => ({ eventId: `p-${visitorId}-${ts}`, visitorId, customer: visitorId, ts, amountCents, currency, orderId: "", payer: null, charged: null });
const view = (visitorId: string, ts: string, over: Partial<VisitorEvent> = {}): VisitorEvent => ({
  visitorId,
  id: `${visitorId}-${ts}`,
  ts,
  type: "pageview",
  name: "page_view",
  host: "acme.dev",
  path: "/",
  referrer: "",
  country: "DE",
  device: "desktop",
  browser: "Chrome",
  os: "Mac OS",
  props: {},
  ...over,
});
const input = (over: Partial<InsightInput>): InsightInput => ({ currency: "USD", purchases: [], events: [], sources: [], countries: [], eventVisitors: [], timeZone: "UTC", partial: false, ...over });

describe("buyerInsights", () => {
  // a: first visit from Google, buys 20 minutes later on a Monday 10:20 UTC.
  // b: comes from t.co on a phone, returns two days later and buys $10 after a pricing event; buys again for $5.
  const events = [
    view("a", "2026-12-07T10:00:00Z", { referrer: "google.com" }),
    view("b", "2026-12-05T09:00:00Z", { referrer: "t.co", device: "mobile", browser: "Safari", os: "iOS", country: "US" }),
    view("b", "2026-12-07T21:00:00Z", { device: "mobile", browser: "Safari", os: "iOS", country: "US" }),
    view("b", "2026-12-07T21:05:00Z", { type: "event", name: "pricing_viewed", device: "mobile", browser: "Safari", os: "iOS", country: "US" }),
  ];
  const purchases = [purchase("a", "2026-12-07T10:20:00Z", 3000), purchase("b", "2026-12-07T21:10:00Z", 1000), purchase("b", "2026-12-08T08:00:00Z", 500), purchase("c", "2026-12-08T08:00:00Z", 999, "EUR"), purchase("d", "2026-12-08T09:00:00Z", 0)];
  const out = buyerInsights(input({ purchases, events, sources: [{ key: "google.com", visitors: 100, pageviews: 0 }, { key: "t.co", visitors: 5, pageviews: 0 }], eventVisitors: [{ key: "pricing_viewed", visitors: 20 }] }));

  it("counts paid purchases in the currency only", () => {
    expect(out).toMatchObject({ revenueCents: 4500, purchases: 3, buyers: 2 });
  });

  it("splits revenue by the device, browser and OS buyers used", () => {
    expect(out.devices).toEqual([
      { key: "desktop", cents: 3000, share: 3000 / 4500 },
      { key: "mobile", cents: 1500, share: 1500 / 4500 },
    ]);
    expect(out.os[0]!.key).toBe("Mac OS");
    expect(out.browsers[1]!.key).toBe("Safari");
  });

  it("measures visits and days to the first purchase", () => {
    expect(out.firstVisitBuyers).toBe(1);
    expect(out.visitsToPurchase.slice(0, 2).map((b) => b.count)).toEqual([1, 1]);
    expect(out.daysToPurchase.find((b) => b.label === "Same day")!.count).toBe(1);
    expect(out.daysToPurchase.find((b) => b.label === "2 days")!.count).toBe(1);
    expect(out.medianDays).toBe(1.3);
  });

  it("ranks sources by revenue, and by purchase rate only with enough visitors", () => {
    expect(out.sourcesByRevenue.map((r) => [r.key, r.cents, r.buyers])).toEqual([
      ["google.com", 3000, 1],
      ["t.co", 1500, 1],
    ]);
    expect(out.sourcesByRate.map((r) => r.key)).toEqual(["google.com"]);
    expect(out.sourcesByRate[0]!.rate).toBe(1 / 100);
    expect(out.sourcesByRevenue[1]!.visitors).toBeLessThan(MIN_RATE_VISITORS);
  });

  it("leaves an unknown country out of the purchase-rate ranking", () => {
    const x = buyerInsights(input({ purchases: [purchase("z", "2026-12-07T10:00:00Z", 100)], countries: [{ key: "", visitors: 50, pageviews: 0 }] }));
    expect(x.countriesByRevenue.map((r) => r.key)).toEqual([""]);
    expect(x.countriesByRate).toEqual([]);
  });

  it("lists events done before buying with how many who did them bought", () => {
    expect(out.events).toEqual([{ name: "pricing_viewed", buyers: 1, visitors: 20, rate: 0.05 }]);
  });

  it("places purchases on the weekday and hour grid in the site's time zone", () => {
    expect(out.times[0]![3]).toBe(1); // Monday 9am to noon UTC
    expect(out.times[0]![7]).toBe(1); // Monday 9pm to midnight
    expect(out.times[1]![2]).toBe(1); // Tuesday 6am to 9am
    const kolkata = buyerInsights(input({ purchases: [purchase("a", "2026-12-07T20:00:00Z", 100)], timeZone: "Asia/Kolkata" }));
    expect(kolkata.times[1]![0]).toBe(1); // 01:30 on Tuesday there
    expect(kolkata.peak).toEqual({ weekday: 1, block: 0 });
  });
});

describe("loadBuyerInsights", () => {
  it("works the insights out of the demo store and adds up to its revenue", async () => {
    const now = new Date("2026-12-04T15:30:00Z");
    const stats = new MemoryStats(demoEvents("demo", now));
    const range = resolveRange({ range: "30d" }, now);
    const out = await loadBuyerInsights(stats, "demo", range, "UTC");
    const summary = await stats.revenueSummary("demo", range);
    expect(out).not.toBeNull();
    expect(out!.revenueCents).toBe(summary.grossCents);
    expect(out!.visitsToPurchase.reduce((n, b) => n + b.count, 0)).toBe(out!.buyers);
    expect(out!.times.flat().reduce((n, c) => n + c, 0)).toBe(out!.purchases);
    expect(out!.sourcesByRevenue.length).toBeGreaterThan(0);
    expect(await loadBuyerInsights(stats, "demo", resolveRange({ range: "custom", from: "2020-01-01", to: "2020-01-02" }, now), "UTC")).toBeNull();
  });
});
