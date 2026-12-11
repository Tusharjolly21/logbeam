import type { ClickHouseClient } from "@clickhouse/client-web";
import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { ClickHouseStats } from "./clickhouse";
import { MemoryStats, type StoredEvent } from "./memory";

const now = new Date("2026-12-04T15:30:00Z");
const range = resolveRange({ range: "7d" }, now);
let n = 0;
const ev = (ts: string, visitor: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `id-${++n}`,
  site_id: "s1",
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path: "/",
  referrer: "",
  utm: {},
  country: "",
  device: "",
  browser: "",
  os: "",
  visitor_id: visitor,
  props: "{}",
  ...extra,
});
const pay = (type: "purchase" | "refund", ts: string, visitor: string, cents: number, extra: Partial<StoredEvent> = {}, currency = "USD") =>
  ev(ts, visitor, { type, name: type, props: JSON.stringify({ amount_cents: cents, currency, order_id: `o${n}` }), ...extra });

describe("MemoryStats revenue", () => {
  const retried = pay("purchase", "2026-12-03T10:30:00Z", "a", 1900);
  const events = [
    ev("2026-12-02T09:00:00Z", "a", { path: "/blog", referrer: "news.ycombinator.com", utm: { utm_campaign: "launch" }, country: "DE", browser: "Firefox" }),
    ev("2026-12-03T10:00:00Z", "a", { path: "/pricing", referrer: "www.google.com" }),
    retried,
    { ...retried }, // the same delivery again
    pay("refund", "2026-12-03T12:00:00Z", "a", 500),
    ev("2026-12-03T11:00:00Z", "b", { path: "/pricing", referrer: "www.google.com", country: "US", device: "mobile" }),
    pay("purchase", "2026-12-03T11:10:00Z", "b", 4900, { user_id: "u-b" }),
    pay("purchase", "2026-12-03T11:20:00Z", "c", 1000), // never seen before: unattributed
    pay("purchase", "2026-12-03T11:30:00Z", "b", 0), // free: not a paying customer
    pay("purchase", "2026-12-03T11:40:00Z", "d", 800, {}, "EUR"),
    pay("purchase", "2026-12-03T11:50:00Z", "e", 700, { site_id: "other" }),
    ev("2026-12-03T14:00:00Z", "f"), // a visit after its payment does not count as the touch
    pay("purchase", "2026-12-03T13:00:00Z", "f", 300),
  ];
  const stats = new MemoryStats(events);

  it("sums the dominant currency and counts the rest aside", async () => {
    expect(await stats.revenueSummary("s1", range)).toEqual({
      currency: "USD",
      grossCents: 1900 + 4900 + 1000 + 0 + 300,
      refundedCents: 500,
      netCents: 8100 - 500,
      purchases: 5,
      refunds: 1,
      payingCustomers: 4,
      otherCurrencyEvents: 1,
      convertedEvents: 0,
      ratesDate: "",
    });
  });

  it("lists one visitor's purchases oldest first, retries once, refunds and other sites left out", async () => {
    const from = new Date("2026-12-01T00:00:00Z");
    const to = new Date("2026-12-04T00:00:00Z");
    expect((await stats.visitorPurchases("s1", "b", from, to, 10)).map((p) => p.amountCents)).toEqual([4900, 0]);
    expect(await stats.visitorPurchases("s1", "b", from, to, 1)).toEqual([expect.objectContaining({ visitorId: "b", customer: "u-b", amountCents: 4900, currency: "USD" })]);
    expect(await stats.visitorPurchases("s1", "a", from, to, 10)).toHaveLength(1);
    expect(await stats.visitorPurchases("s1", "e", from, to, 10)).toEqual([]);
    expect(await stats.visitorPurchases("s1", "b", from, new Date("2026-12-03T11:10:00Z"), 10)).toEqual([]);
  });

  it("lists purchases newest first with the customer", async () => {
    const rows = await stats.purchases("s1", range, 3, 0);
    expect(rows.map((r) => r.amountCents)).toEqual([300, 800, 0]);
    const named = (await stats.purchases("s1", range, 10, 0)).find((r) => r.visitorId === "b" && r.amountCents === 4900);
    expect(named?.customer).toBe("u-b");
    expect(await stats.purchases("s1", range, 10, 4)).toHaveLength(2);
  });

  it("attributes net revenue to the first touch", async () => {
    const rows = await stats.attribution("s1", range, "source", "USD", 10);
    expect(rows).toEqual([
      { key: "www.google.com", revenueCents: 4900, purchases: 2, customers: 1 },
      { key: "news.ycombinator.com", revenueCents: 1900 - 500, purchases: 1, customers: 1 },
      { key: "", revenueCents: 1300, purchases: 2, customers: 2 },
    ]);
    const landing = await stats.attribution("s1", range, "landing", "USD", 10);
    expect(landing.find((r) => r.key === "/blog")?.revenueCents).toBe(1400);
    const campaign = await stats.attribution("s1", range, "campaign", "USD", 10);
    expect(campaign.find((r) => r.key === "launch")).toEqual({ key: "launch", revenueCents: 1400, purchases: 1, customers: 1 });
  });

  it("drills into one row by the buyers' first page view", async () => {
    const google = await stats.attributionDetail("s1", range, "source", "www.google.com", "USD", 10);
    // Only b's payments: a's first touch is news.ycombinator.com.
    expect(google.total).toEqual({ key: "www.google.com", revenueCents: 4900, purchases: 2, customers: 1 });
    expect(google.breakdowns.landing).toEqual([{ key: "/pricing", revenueCents: 4900, purchases: 2, customers: 1 }]);
    expect(google.breakdowns.country).toEqual([{ key: "US", revenueCents: 4900, purchases: 2, customers: 1 }]);
    expect(google.breakdowns.device.map((r) => r.key)).toEqual(["mobile"]);

    const hn = await stats.attributionDetail("s1", range, "source", "news.ycombinator.com", "USD", 10);
    expect(hn.total.revenueCents).toBe(1900 - 500);
    expect(hn.breakdowns.landing).toEqual([{ key: "/blog", revenueCents: 1400, purchases: 1, customers: 1 }]);
    expect(hn.breakdowns.browser).toEqual([{ key: "Firefox", revenueCents: 1400, purchases: 1, customers: 1 }]);

    // The unattributed row: c was never seen, f's only visit came after paying.
    const none = await stats.attributionDetail("s1", range, "source", "", "USD", 10);
    expect(none.total).toEqual({ key: "", revenueCents: 1300, purchases: 2, customers: 2 });
    expect(none.breakdowns.source).toEqual([{ key: "", revenueCents: 1300, purchases: 2, customers: 2 }]);
  });

  it("drills by landing page and keeps each dimension to the limit", async () => {
    const pricing = await stats.attributionDetail("s1", range, "landing", "/pricing", "USD", 1);
    expect(pricing.total.purchases).toBe(2);
    expect(pricing.breakdowns.source).toEqual([{ key: "www.google.com", revenueCents: 4900, purchases: 2, customers: 1 }]);
    const missing = await stats.attributionDetail("s1", range, "campaign", "nope", "USD", 10);
    expect(missing.total).toEqual({ key: "nope", revenueCents: 0, purchases: 0, customers: 0 });
    expect(missing.breakdowns.country).toEqual([]);
  });

  it("returns the events of the named visitors only", async () => {
    const out = await stats.eventsOfVisitors("s1", ["a", "b"], new Date("2026-12-01T00:00:00Z"), new Date("2026-12-05T00:00:00Z"), 100);
    expect(new Set(out.map((e) => e.visitorId))).toEqual(new Set(["a", "b"]));
    expect(out.every((e) => e.type === "pageview")).toBe(true);
    expect(await stats.eventsOfVisitors("s1", [], new Date(0), now, 10)).toEqual([]);
  });
});

describe("ClickHouseStats revenue", () => {
  function fake(result: unknown[]) {
    const calls: { query: string; query_params: Record<string, unknown> }[] = [];
    const client = {
      query: async (args: { query: string; query_params: Record<string, unknown> }) => {
        calls.push(args);
        return { json: async () => result };
      },
    } as unknown as ClickHouseClient;
    return { client, calls };
  }

  it("collapses retried deliveries and never inlines values", async () => {
    const { client, calls } = fake([
      { currency: "USD", type: "purchase", events: "3", cents: "7800", customers: "2" },
      { currency: "USD", type: "refund", events: "1", cents: "500", customers: "0" },
    ]);
    const s = await new ClickHouseStats(client).revenueSummary("site'; DROP TABLE x", range);
    expect(s).toMatchObject({ currency: "USD", grossCents: 7800, refundedCents: 500, netCents: 7300, payingCustomers: 2 });
    expect(calls[0]!.query).toContain("GROUP BY event_id");
    expect(calls[0]!.query).not.toContain("DROP");
    expect(calls[0]!.query).not.toMatch(/\bFINAL\b/);
    expect(calls[0]!.query_params.site).toBe("site'; DROP TABLE x");
  });

  it("binds the currency and the look-back for attribution", async () => {
    const { client, calls } = fake([{ key: "x.com", revenue: "1900", purchases: "1", customers: "1" }]);
    const rows = await new ClickHouseStats(client).attribution("s1", range, "source", "EUR'--", 5);
    expect(rows).toEqual([{ key: "x.com", revenueCents: 1900, purchases: 1, customers: 1 }]);
    expect(calls[0]!.query).not.toContain("EUR'--");
    expect(calls[0]!.query_params).toMatchObject({ currency: "EUR'--", limit: 5, lookback: "2026-10-29 00:00:00.000" });
  });

  it("drills into a row in one query, binding the row and never inlining it", async () => {
    const { client, calls } = fake([
      { dim: "total", value: "x.com", revenue: "1900", purchases: "2", customers: "1" },
      { dim: "country", value: "DE", revenue: "1900", purchases: "2", customers: "1" },
      { dim: "bogus", value: "?", revenue: "1", purchases: "1", customers: "1" },
    ]);
    const detail = await new ClickHouseStats(client).attributionDetail("s1", range, "source", "x.com'--", "USD", 8);
    expect(detail.total).toEqual({ key: "x.com'--", revenueCents: 1900, purchases: 2, customers: 1 });
    expect(detail.breakdowns.country).toEqual([{ key: "DE", revenueCents: 1900, purchases: 2, customers: 1 }]);
    expect(detail.breakdowns.os).toEqual([]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.query).not.toContain("x.com");
    expect(calls[0]!.query).toContain("LIMIT {limit:UInt32} BY dim");
    expect(calls[0]!.query_params).toMatchObject({ touch: "x.com'--", currency: "USD", limit: 8, lookback: "2026-10-29 00:00:00.000" });
  });

  it("skips the query for no visitors", async () => {
    const { client, calls } = fake([]);
    expect(await new ClickHouseStats(client).eventsOfVisitors("s1", [], new Date(0), now, 10)).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});
