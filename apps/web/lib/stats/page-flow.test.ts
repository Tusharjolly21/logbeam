import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "./memory";
import { lowerMedian, OUTSIDE, pageFlow } from "./page-flow";

const s = (...steps: [number, string][]) => steps.map(([t, path]) => ({ t: t * 1000, path }));

describe("pageFlow", () => {
  const sessions = [
    s([0, "/"], [10, "/pricing"], [70, "/signup"]),
    s([0, "/pricing"], [5, "/pricing"], [40, "/"]),
    s([0, "/blog"], [20, "/pricing"]),
    s([0, "/"], [30, "/pricing"], [50, "/docs"], [90, "/pricing"], [100, "/signup"]),
    s([0, "/about"]),
  ];

  it("counts where people came from and went next, a reload in a row counting once", () => {
    const flow = pageFlow(sessions, "/pricing", 10);
    expect(flow.total).toBe(5);
    expect(flow.entries).toBe(1);
    expect(flow.exits).toBe(1);
    expect(flow.previous).toEqual([
      { key: "/", count: 2 },
      { key: OUTSIDE, count: 1 },
      { key: "/blog", count: 1 },
      { key: "/docs", count: 1 },
    ]);
    expect(flow.next).toEqual([
      { key: "/signup", count: 2 },
      { key: OUTSIDE, count: 1 },
      { key: "/", count: 1 },
      { key: "/docs", count: 1 },
    ]);
  });

  it("times each view up to the next page view, leaving out the last view of a session", () => {
    // 60 (→ /signup), 5 (reload), 35 (→ /), 20 (→ /docs), 10 (→ /signup); the /blog session's /pricing is its last view.
    expect(pageFlow(sessions, "/pricing", 10).timeOnPage).toEqual({ timed: 5, medianSeconds: 20 });
    expect(pageFlow(sessions, "/about", 10).timeOnPage).toEqual({ timed: 0, medianSeconds: null });
  });

  it("cuts the lists to the limit and is empty for a page nobody saw", () => {
    expect(pageFlow(sessions, "/pricing", 1).previous).toEqual([{ key: "/", count: 2 }]);
    expect(pageFlow(sessions, "/nowhere", 10)).toEqual({ total: 0, entries: 0, exits: 0, previous: [], next: [], timeOnPage: { timed: 0, medianSeconds: null } });
  });

  it("takes the lower median", () => {
    expect(lowerMedian([4, 1, 3, 2])).toBe(2);
    expect(lowerMedian([5])).toBe(5);
    expect(lowerMedian([])).toBeNull();
  });
});

describe("MemoryStats page report", () => {
  let n = 0;
  const base = { site_id: "s", host: "example.com", referrer: "", utm: {}, country: "", device: "", browser: "", os: "", props: "{}" };
  const view = (visitor: string, ts: string, path: string): StoredEvent => ({ ...base, event_id: `e${++n}`, ts, visitor_id: visitor, type: "pageview", name: "page_view", path });
  const event = (visitor: string, ts: string, name: string, path = "/"): StoredEvent => ({ ...base, event_id: `e${++n}`, ts, visitor_id: visitor, type: "event", name, path });
  const scroll = (ts: string, path: string, depth: number): StoredEvent => ({ ...base, event_id: `e${++n}`, ts, visitor_id: "x", type: "scroll", name: "scroll_depth", path, props: JSON.stringify({ depth }) });
  const purchase = (visitor: string, ts: string, cents: number, currency = "USD"): StoredEvent => ({
    ...base,
    event_id: `e${++n}`,
    ts,
    visitor_id: visitor,
    type: "purchase",
    name: "purchase",
    path: "",
    props: JSON.stringify({ amount_cents: cents, currency, order_id: `o${n}` }),
  });

  const events = [
    // a: home, pricing, signs up; buys later that day.
    view("a", "2026-12-03T10:00:00Z", "/"),
    view("a", "2026-12-03T10:00:30Z", "/pricing"),
    event("a", "2026-12-03T10:02:00Z", "signup", "/pricing"),
    purchase("a", "2026-12-03T12:00:00Z", 4900),
    // b: signs up first, then looks at pricing (the goal came before the page), and buys in euros.
    event("b", "2026-12-03T11:00:00Z", "signup"),
    view("b", "2026-12-03T11:00:10Z", "/pricing"),
    purchase("b", "2026-12-03T11:30:00Z", 2000, "EUR"),
    // c: never sees pricing, buys anyway.
    view("c", "2026-12-03T09:00:00Z", "/docs"),
    purchase("c", "2026-12-03T09:10:00Z", 1000),
    // d: saw pricing a week earlier, buys today (free order).
    view("d", "2026-11-26T09:00:00Z", "/pricing"),
    purchase("d", "2026-12-03T09:00:00Z", 0),
    // e: buys before ever seeing pricing.
    purchase("e", "2026-12-03T08:00:00Z", 3000),
    view("e", "2026-12-03T08:30:00Z", "/pricing"),
    scroll("2026-12-03T10:01:00Z", "/pricing", 80),
    scroll("2026-12-03T11:01:00Z", "/pricing", 40),
    scroll("2026-12-03T09:01:00Z", "/docs", 100),
  ];
  const stats = new MemoryStats(events);
  const range = resolveRange({ range: "custom", from: "2026-12-03", to: "2026-12-03" }, new Date("2026-12-04T00:00:00Z"));

  it("flows through the page", async () => {
    const flow = await stats.pageFlow("s", range, "/pricing", 10);
    expect(flow.total).toBe(3);
    expect(flow.entries).toBe(2);
    expect(flow.exits).toBe(3);
    expect(flow.previous).toEqual([
      { key: OUTSIDE, count: 2 },
      { key: "/", count: 1 },
    ]);
    expect(flow.timeOnPage).toEqual({ timed: 0, medianSeconds: null });
  });

  it("reads the page's scroll depth", async () => {
    expect(await stats.pageScroll("s", range, "/pricing")).toEqual({ views: 2, total: 120, deep: 1 });
    expect(await stats.pageScroll("s", range, "/none")).toEqual({ views: 0, total: 0, deep: 0 });
  });

  it("counts goals reached after the page only", async () => {
    const goals = [
      { kind: "event" as const, match: "signup" },
      { kind: "page" as const, match: "/pricing" },
      { kind: "page" as const, match: "/docs" },
    ];
    expect(await stats.pageGoals("s", range, "/pricing", goals)).toEqual({ visits: 3, reached: [1, 3, 0] });
    expect(await stats.pageGoals("s", range, "/pricing", [])).toEqual({ visits: 3, reached: [] });
  });

  it("counts purchases by people who saw the page first, in one currency", async () => {
    expect(await stats.pagePurchases("s", range, "/pricing", "USD")).toEqual({ purchases: 2, buyers: 1, revenueCents: 4900 });
    expect(await stats.pagePurchases("s", range, "/pricing", "EUR")).toEqual({ purchases: 1, buyers: 1, revenueCents: 2000 });
    expect(await stats.pagePurchases("s", range, "/about", "USD")).toEqual({ purchases: 0, buyers: 0, revenueCents: 0 });
  });
});
