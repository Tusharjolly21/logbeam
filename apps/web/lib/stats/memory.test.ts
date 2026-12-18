import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { demoEvents } from "./demo";
import { loadOverview } from "./index";
import { MemoryStats, type StoredEvent } from "./memory";

const now = new Date("2026-12-04T15:30:00Z");
let n = 0;
const ev = (ts: string, visitor: string, path = "/", referrer = "", extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `id-${++n}`,
  site_id: "s1",
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path,
  referrer,
  utm: {},
  country: "",
  device: "",
  browser: "",
  os: "",
  visitor_id: visitor,
  props: "{}",
  ...extra,
});

describe("MemoryStats", () => {
  const events = [
    ev("2026-12-03T10:00:00Z", "a", "/", "www.google.com"),
    ev("2026-12-03T10:05:00Z", "a", "/pricing", "example.com"), // internal navigation
    ev("2026-12-03T11:00:00Z", "b", "/", "x.com"),
    ev("2026-12-04T09:00:00Z", "a", "/"), // same id string on another day = new visitor (rotation)
    { ...ev("2026-12-04T09:00:00Z", "a", "/"), event_id: "id-4" }, // retried duplicate
    ev("2026-12-04T09:30:00Z", "c", "/docs", "", { type: "event" }), // custom events are not pageviews
    ev("2026-12-04T09:30:00Z", "c", "/docs", "", { site_id: "other" }), // other site
    ev("2026-11-22T09:30:00Z", "z", "/old"), // previous period
  ];
  const stats = new MemoryStats(events);
  const range = resolveRange({ range: "7d" }, now);

  it("counts distinct pageviews and sums daily unique visitors", async () => {
    expect(await stats.summary("s1", range)).toEqual({ pageviews: 4, visitors: 3 });
  });

  it("fills the series with zero days", async () => {
    const s = await stats.series("s1", range, now);
    expect(s).toHaveLength(7);
    expect(s.at(-2)).toEqual({ t: "2026-12-03T00:00:00.000Z", pageviews: 3, visitors: 2 });
    expect(s.at(-1)).toEqual({ t: "2026-12-04T00:00:00.000Z", pageviews: 1, visitors: 1 });
    expect(s[0]).toEqual({ t: "2026-11-28T00:00:00.000Z", pageviews: 0, visitors: 0 });
  });

  it("buckets by week, counting a visitor once per day inside the week", async () => {
    const weeks = { ...range, interval: "week" as const };
    // Nov 28 (Saturday) to Dec 4: the part week to Sunday Nov 29, then the week from Monday Nov 30.
    expect(await stats.series("s1", weeks, now)).toEqual([
      { t: "2026-11-28T00:00:00.000Z", pageviews: 0, visitors: 0 },
      { t: "2026-11-30T00:00:00.000Z", pageviews: 4, visitors: 3 },
    ]);
  });

  it("buckets by hour for single days", async () => {
    const s = await stats.series("s1", resolveRange({ range: "yesterday" }, now), now);
    expect(s).toHaveLength(24);
    expect(s[10]).toMatchObject({ pageviews: 2, visitors: 1 });
    expect(s[11]).toMatchObject({ pageviews: 1, visitors: 1 });
  });

  it("ranks top pages and referrers by visitors", async () => {
    expect(await stats.breakdown("s1", range, "page", 10)).toEqual([
      { key: "/", pageviews: 3, visitors: 3 },
      { key: "/pricing", pageviews: 1, visitors: 1 },
    ]);
    // Entry source per visitor-day: a came from Google on Dec 3 (2 views), b from x.com, a direct on Dec 4.
    expect(await stats.breakdown("s1", range, "source", 10)).toEqual([
      { key: "www.google.com", pageviews: 2, visitors: 1 },
      { key: "", pageviews: 1, visitors: 1 },
      { key: "x.com", pageviews: 1, visitors: 1 },
    ]);
    expect(await stats.breakdown("s1", range, "source", 1)).toHaveLength(1);
  });

  it("never credits a payment checkout as the source of a buyer coming back from it", async () => {
    const paid = new MemoryStats([
      // c found the site on Google, paid on Dodo and came back: the return is not a new source.
      ev("2026-12-03T10:00:00Z", "c", "/pricing", "google.com"),
      ev("2026-12-03T10:05:00Z", "c", "/thanks", "checkout.dodopayments.com"),
      // d's first page view of the day is the return from Stripe (its earlier visit had another id): direct, not Stripe.
      ev("2026-12-03T11:00:00Z", "d", "/thanks", "checkout.stripe.com"),
    ]);
    expect(await paid.breakdown("s1", range, "source", 10)).toEqual([
      { key: "google.com", pageviews: 2, visitors: 1 },
      { key: "", pageviews: 1, visitors: 1 },
    ]);
    const channels = await paid.breakdown("s1", range, "channel", 10);
    expect(channels.map((r) => r.key).sort()).toEqual(["direct", "organic_search"]);
    const visitors = await paid.visitors("s1", range, 10, 0);
    expect(visitors.map((v) => [v.visitorId, v.entryReferrer]).sort()).toEqual([["c", "google.com"], ["d", ""]]);
  });

  it("attributes UTM tags to the visitor's entry page, not to every page view", async () => {
    const tagged = new MemoryStats([
      ev("2026-12-03T10:00:00Z", "a", "/", "", { utm: { utm_source: "newsletter", utm_campaign: "launch" } }),
      ev("2026-12-03T10:01:00Z", "a", "/pricing"),
      ev("2026-12-03T10:02:00Z", "a", "/signup"),
      ev("2026-12-03T11:00:00Z", "b", "/"),
    ]);
    expect(await tagged.breakdown("s1", range, "utm_source", 10)).toEqual([
      { key: "newsletter", pageviews: 3, visitors: 1 },
      { key: "", pageviews: 1, visitors: 1 },
    ]);
    expect(await tagged.breakdown("s1", range, "utm_campaign", 10)).toContainEqual({ key: "launch", pageviews: 3, visitors: 1 });
    expect(await tagged.breakdown("s1", range, "utm_medium", 10)).toEqual([{ key: "", pageviews: 4, visitors: 2 }]);
  });

  it("breaks page views down by device, browser, OS and country", async () => {
    const clients = new MemoryStats([
      ev("2026-12-03T10:00:00Z", "a", "/", "", { device: "mobile", browser: "Safari", os: "iOS", country: "DE" }),
      ev("2026-12-03T10:01:00Z", "a", "/pricing", "", { device: "mobile", browser: "Safari", os: "iOS", country: "DE" }),
      ev("2026-12-03T11:00:00Z", "b", "/", "", { device: "desktop", browser: "Chrome", os: "Windows", country: "US" }),
      ev("2026-12-04T11:00:00Z", "c", "/", "", { device: "desktop", browser: "Firefox", os: "Windows", country: "US" }),
    ]);
    expect(await clients.breakdown("s1", range, "device", 10)).toEqual([
      { key: "desktop", pageviews: 2, visitors: 2 },
      { key: "mobile", pageviews: 2, visitors: 1 },
    ]);
    expect(await clients.breakdown("s1", range, "browser", 10)).toEqual([
      { key: "Safari", pageviews: 2, visitors: 1 },
      { key: "Chrome", pageviews: 1, visitors: 1 },
      { key: "Firefox", pageviews: 1, visitors: 1 },
    ]);
    expect(await clients.breakdown("s1", range, "os", 10)).toEqual([
      { key: "Windows", pageviews: 2, visitors: 2 },
      { key: "iOS", pageviews: 2, visitors: 1 },
    ]);
    expect(await clients.breakdown("s1", range, "country", 10)).toEqual([
      { key: "US", pageviews: 2, visitors: 2 },
      { key: "DE", pageviews: 2, visitors: 1 },
    ]);
  });

  it("loads the previous period for comparison", async () => {
    const o = await loadOverview(stats, "s1", range, ["page"], 10, now);
    expect(o.previous).toEqual({ pageviews: 1, visitors: 1 });
  });

  it("loads each requested breakdown once", async () => {
    const o = await loadOverview(stats, "s1", range, ["page", "source", "page"], 10, now);
    expect(Object.keys(o.breakdowns).sort()).toEqual(["page", "source"]);
    expect(o.breakdowns.page).toHaveLength(2);
  });
});

describe("MemoryStats custom events", () => {
  const range = resolveRange({ range: "7d" }, now);
  const custom = (ts: string, visitor: string, name: string, props: unknown) =>
    ev(ts, visitor, "/signup", "", { type: "event", name, props: JSON.stringify(props) });
  const stats = new MemoryStats([
    custom("2026-12-03T10:00:00Z", "a", "signup", { plan: "pro", seats: 3 }),
    custom("2026-12-03T10:01:00Z", "b", "signup", { plan: "free" }),
    custom("2026-12-03T10:02:00Z", "c", "signup", { plan: "pro", trial: true }),
    custom("2026-12-04T10:02:00Z", "c", "signup", {}), // next day: a new visitor
    custom("2026-12-03T11:00:00Z", "a", "cta_click", { location: "hero" }),
    custom("2026-12-03T11:01:00Z", "a", "cta_click", { location: "hero" }),
    { ...custom("2026-12-03T11:01:00Z", "a", "cta_click", { location: "hero" }), event_id: "dup" },
    { ...custom("2026-12-03T11:01:00Z", "a", "cta_click", { location: "hero" }), event_id: "dup" }, // retried
    ev("2026-12-03T10:00:00Z", "a", "/signup"), // a pageview, not a custom event
    { ...custom("2026-12-03T10:00:00Z", "z", "signup", { plan: "pro" }), site_id: "other" },
  ]);

  it("ranks event names by visitors, counting retried events once", async () => {
    expect(await stats.eventNames("s1", range, 10)).toEqual([
      { key: "signup", events: 4, visitors: 4 },
      { key: "cta_click", events: 3, visitors: 1 },
    ]);
  });

  it("lists property keys by frequency", async () => {
    expect(await stats.eventPropertyKeys("s1", range, "signup", 10)).toEqual(["plan", "seats", "trial"]);
    expect(await stats.eventPropertyKeys("s1", range, "signup", 1)).toEqual(["plan"]);
    expect(await stats.eventPropertyKeys("s1", range, "missing", 10)).toEqual([]);
  });

  it("breaks an event down by property value, with non-strings as JSON and missing as empty", async () => {
    expect(await stats.eventProperty("s1", range, "signup", "plan", 10)).toEqual([
      { key: "pro", events: 2, visitors: 2 },
      { key: "", events: 1, visitors: 1 },
      { key: "free", events: 1, visitors: 1 },
    ]);
    expect(await stats.eventProperty("s1", range, "signup", "seats", 10)).toContainEqual({ key: "3", events: 1, visitors: 1 });
    expect(await stats.eventProperty("s1", range, "signup", "trial", 10)).toContainEqual({ key: "true", events: 1, visitors: 1 });
  });

  it("treats malformed props as empty", async () => {
    const bad = new MemoryStats([ev("2026-12-03T10:00:00Z", "a", "/", "", { type: "event", name: "x", props: "not json" })]);
    expect(await bad.eventPropertyKeys("s1", range, "x", 10)).toEqual([]);
    expect(await bad.eventProperty("s1", range, "x", "k", 10)).toEqual([{ key: "", events: 1, visitors: 1 }]);
  });
});

describe("demoEvents", () => {
  it("is deterministic and only contains events before now", () => {
    const a = demoEvents("s1", now, 10);
    expect(a.length).toBeGreaterThan(500);
    expect(demoEvents("s1", now, 10)).toEqual(a);
    expect(a.every((e) => Date.parse(e.ts) < now.getTime())).toBe(true);
    expect(new Set(a.map((e) => e.event_id)).size).toBe(a.length);
  });

  it("includes custom events with JSON props", () => {
    const custom = demoEvents("s1", now, 10).filter((e) => e.type === "event");
    expect(new Set(custom.map((e) => e.name))).toContain("signup");
    expect(custom.every((e) => typeof JSON.parse(e.props) === "object")).toBe(true);
  });
});

describe("MemoryStats engagement", () => {
  const range = resolveRange({ range: "7d" }, now);
  const stats = new MemoryStats([
    ev("2026-12-03T10:00:00Z", "a", "/"), // a: one session of 2 page views and a custom event, 90 s
    ev("2026-12-03T10:00:30Z", "a", "/pricing"),
    ev("2026-12-03T10:01:30Z", "a", "/pricing", "", { type: "event", name: "cta_click" }),
    ev("2026-12-03T12:00:00Z", "a", "/"), // a again, more than 30 minutes later: a bounce
    ev("2026-12-03T11:00:00Z", "b", "/"), // b: a bounce
    ev("2026-12-03T13:00:00Z", "c", "/", "", { type: "event", name: "signup" }), // c: lone custom event, not a bounce
    ev("2026-12-04T10:00:00Z", "a", "/"), // another day is another visitor
    ev("2026-12-04T10:00:20Z", "a", "/docs"), // 20 s
    ev("2026-12-03T10:00:00Z", "z", "/", "", { site_id: "other" }),
  ]);

  it("derives sessions, bounces and the median visit duration", async () => {
    expect(await stats.engagement("s1", range)).toEqual({ sessions: 5, bounces: 2, medianDurationSeconds: 20 });
  });

  it("has no sessions for an empty range", async () => {
    expect(await stats.engagement("s1", resolveRange({ range: "yesterday" }, new Date("2026-12-20T00:00:00Z")))).toEqual({
      sessions: 0,
      bounces: 0,
      medianDurationSeconds: null,
    });
  });

  it("is included in the overview, with the previous period", async () => {
    const o = await loadOverview(stats, "s1", range, [], 10, now);
    expect(o.engagement.sessions).toBe(5);
    expect(o.previousEngagement).toEqual({ sessions: 0, bounces: 0, medianDurationSeconds: null });
  });
});

describe("MemoryStats entry, exit, hostname and AI referrals", () => {
  const range = resolveRange({ range: "7d" }, now);
  const stats = new MemoryStats([
    // a: lands on /blog from ChatGPT, then /pricing, leaves on /signup
    ev("2026-12-03T10:00:00Z", "a", "/blog", "chatgpt.com"),
    ev("2026-12-03T10:01:00Z", "a", "/pricing", "example.com"),
    ev("2026-12-03T10:02:00Z", "a", "/signup", "example.com"),
    // b: lands on /blog from Perplexity (subdomain), leaves right away
    ev("2026-12-03T11:00:00Z", "b", "/blog", "www.perplexity.ai"),
    // c: lands on / from Google
    ev("2026-12-03T12:00:00Z", "c", "/", "www.google.com"),
    ev("2026-12-03T12:01:00Z", "c", "/pricing", "example.com"),
    // d: direct, on another hostname
    ev("2026-12-03T13:00:00Z", "d", "/", "", { host: "docs.example.com" }),
  ]);

  it("groups visitor-days by their first page view for entry pages", async () => {
    expect(await stats.breakdown("s1", range, "entry_page", 10)).toEqual([
      { key: "/blog", pageviews: 4, visitors: 2 },
      { key: "/", pageviews: 3, visitors: 2 },
    ]);
  });

  it("groups visitor-days by their last page view for exit pages", async () => {
    expect(await stats.breakdown("s1", range, "exit_page", 10)).toEqual([
      { key: "/signup", pageviews: 3, visitors: 1 },
      { key: "/pricing", pageviews: 2, visitors: 1 },
      { key: "/", pageviews: 1, visitors: 1 },
      { key: "/blog", pageviews: 1, visitors: 1 },
    ]);
  });

  it("breaks page views down by hostname", async () => {
    expect(await stats.breakdown("s1", range, "hostname", 10)).toEqual([
      { key: "example.com", pageviews: 6, visitors: 3 },
      { key: "docs.example.com", pageviews: 1, visitors: 1 },
    ]);
  });

  it("lists only AI assistants as AI referrals, by the visitor's entry referrer", async () => {
    expect(await stats.breakdown("s1", range, "ai_source", 10)).toEqual([
      { key: "chatgpt.com", pageviews: 3, visitors: 1 },
      { key: "www.perplexity.ai", pageviews: 1, visitors: 1 },
    ]);
  });
});

describe("MemoryStats active times", () => {
  // now is Friday 2026-12-04, so the window is 2026-11-07 .. 2026-12-04 (28 days).
  const stats = new MemoryStats([
    ev("2026-12-01T09:05:00Z", "a", "/"), // Tuesday 09:00
    ev("2026-12-01T09:40:00Z", "a", "/pricing"), // same visitor, same hour: once
    ev("2026-12-01T09:50:00Z", "b", "/"), // second visitor in that hour
    ev("2026-11-24T09:10:00Z", "c", "/"), // Tuesday a week earlier
    ev("2026-12-02T14:00:00Z", "a", "/", "", { type: "event", name: "signup" }), // custom events are activity too
    ev("2026-11-06T09:00:00Z", "d", "/"), // before the window
    ev("2026-12-01T09:00:00Z", "z", "/", "", { site_id: "other" }),
  ]);

  it("averages unique visitors per weekday and hour over the 4 occurrences of that weekday", async () => {
    const t = await stats.activeTimes("s1", now, "UTC");
    expect(t.cells[1]![9]).toBe(0.8); // Tuesday 09:00: (2 + 1) / 4
    expect(t.cells[2]![14]).toBe(0.3); // Wednesday 14:00: 1 / 4
    expect(t.cells[0]![9]).toBeNull();
    expect(t.max).toBe(0.8);
    expect(t).toMatchObject({ timeZone: "UTC", firstDay: "2026-11-07", lastDay: "2026-12-04" });
  });

  it("buckets by the local hour of the requested zone", async () => {
    const t = await stats.activeTimes("s1", now, "Asia/Kolkata"); // UTC+5:30
    // Tuesday Dec 1: a at 14:35 and 15:10, b at 15:20. Tuesday Nov 24: c at 14:40.
    expect(t.cells[1]![14]).toBe(0.5); // a on Dec 1 + c on Nov 24 = 2, over 4 Tuesdays
    expect(t.cells[1]![15]).toBe(0.5); // a and b on Dec 1 = 2
    expect(t.cells[1]![9]).toBeNull();
  });
});

describe("MemoryStats visitors", () => {
  const range = resolveRange({ range: "7d" }, now);
  const stats = new MemoryStats([
    ev("2026-12-03T10:00:00Z", "a", "/blog", "www.bing.com", { country: "IN", device: "desktop", browser: "Chrome", os: "macOS" }),
    ev("2026-12-03T10:01:00Z", "a", "/pricing", "example.com"),
    ev("2026-12-03T10:02:00Z", "a", "/pricing", "", { type: "event", name: "pricing_viewed", props: '{"plan":"pro"}' }),
    { ...ev("2026-12-03T10:01:00Z", "a", "/pricing", "example.com"), event_id: "id-dup" },
    { ...ev("2026-12-03T10:01:00Z", "a", "/pricing", "example.com"), event_id: "id-dup" }, // retried
    ev("2026-12-04T09:00:00Z", "b", "/", "example.com"), // self-referral is direct
    ev("2026-12-04T09:00:00Z", "c", "/", "", { type: "event", name: "signup" }), // only a custom event
    ev("2026-12-03T10:00:00Z", "z", "/", "", { site_id: "other" }),
  ]);

  it("lists visitors most recently active first, with their entry and client", async () => {
    const rows = await stats.visitors("s1", range, 10, 0);
    expect(rows.map((r) => r.visitorId)).toEqual(["b", "c", "a"]);
    expect(rows[2]).toEqual({
      visitorId: "a",
      firstSeen: "2026-12-03T10:00:00.000Z",
      lastSeen: "2026-12-03T10:02:00.000Z",
      pageviews: 3,
      events: 1,
      entryPath: "/blog",
      entryReferrer: "www.bing.com",
      country: "IN",
      device: "desktop",
      browser: "Chrome",
      os: "macOS",
    });
    expect(rows[0]).toMatchObject({ entryReferrer: "", entryPath: "/" });
    expect(rows[1]).toMatchObject({ pageviews: 0, events: 1, entryPath: "" });
  });

  it("shows where a visitor is now when they came from another country before", async () => {
    const moved = new MemoryStats([
      ev("2026-12-03T10:00:00Z", "m", "/", "", { country: "GB", browser: "Firefox" }),
      ev("2026-12-04T01:04:00Z", "m", "/a", "", { country: "FI", browser: "Firefox" }),
      ev("2026-12-04T01:05:00Z", "m", "/a", "", { type: "event", name: "copy" }),
    ]);
    expect((await moved.visitors("s1", range, 10, 0))[0]).toMatchObject({ country: "FI", browser: "Firefox" });
  });

  it("keeps only the visitors who completed a goal, with all of their activity", async () => {
    const signedUp = await stats.visitors("s1", range, 10, 0, { goal: { kind: "event", match: "signup" } });
    expect(signedUp.map((r) => r.visitorId)).toEqual(["c"]);
    const pricing = await stats.visitors("s1", range, 10, 0, { goal: { kind: "page", match: "/pri*" } });
    expect(pricing.map((r) => r.visitorId)).toEqual(["a"]);
    expect(pricing[0]).toMatchObject({ pageviews: 3, events: 1, entryPath: "/blog" });
    expect(await stats.visitors("s1", range, 10, 0, { goal: { kind: "event", match: "nobody" } })).toEqual([]);
  });

  it("sorts by first seen, page views or events, breaking ties by last activity then id", async () => {
    const order = async (sort: "recent" | "new" | "pageviews" | "events") => (await stats.visitors("s1", range, 10, 0, { sort })).map((r) => r.visitorId);
    expect(await order("recent")).toEqual(["b", "c", "a"]);
    expect(await order("new")).toEqual(["b", "c", "a"]);
    expect(await order("pageviews")).toEqual(["a", "b", "c"]);
    expect(await order("events")).toEqual(["c", "a", "b"]);
  });

  it("pages with limit and offset", async () => {
    expect((await stats.visitors("s1", range, 1, 1)).map((r) => r.visitorId)).toEqual(["c"]);
    expect(await stats.visitors("s1", range, 10, 3)).toEqual([]);
  });

  it("returns one visitor's events in order with parsed props", async () => {
    const events = await stats.visitorEvents("s1", "a", new Date("2026-12-01T00:00:00Z"), new Date("2026-12-05T00:00:00Z"), 100);
    expect(events.map((e) => [e.type, e.path])).toEqual([
      ["pageview", "/blog"],
      ["pageview", "/pricing"],
      ["pageview", "/pricing"],
      ["pageview", "/pricing"],
      ["event", "/pricing"],
    ]);
    expect(events.at(-1)).toMatchObject({ name: "pricing_viewed", props: { plan: "pro" } });
  });

  it("respects the time window, the limit and the site", async () => {
    expect(await stats.visitorEvents("s1", "a", new Date("2026-12-03T10:01:00Z"), new Date("2026-12-03T10:02:00Z"), 100)).toHaveLength(3);
    expect(await stats.visitorEvents("s1", "a", new Date("2026-12-01T00:00:00Z"), new Date("2026-12-05T00:00:00Z"), 2)).toHaveLength(2);
    expect(await stats.visitorEvents("other", "a", new Date("2026-12-01T00:00:00Z"), new Date("2026-12-05T00:00:00Z"), 100)).toEqual([]);
  });
});

describe("MemoryStats in a site's time zone", () => {
  // In UTC the days are {17:00, 20:00} on Dec 3 and {02:00} on Dec 4. In Kolkata (+5:30) they are
  // {22:30} on Dec 3 and {01:30, 07:30} on Dec 4: same totals, different days.
  const stats = new MemoryStats([ev("2026-12-03T17:00:00Z", "a"), ev("2026-12-03T20:00:00Z", "a"), ev("2026-12-04T02:00:00Z", "a")]);

  it("counts a visitor once per local day", async () => {
    const kolkata = resolveRange({ range: "7d" }, now, "Asia/Kolkata");
    const utc = resolveRange({ range: "7d" }, now);
    expect((await stats.summary("s1", kolkata)).visitors).toBe(2); // Dec 3 and Dec 4 in Kolkata
    expect((await stats.summary("s1", utc)).visitors).toBe(2);
    expect((await stats.series("s1", utc, now)).filter((p) => p.pageviews > 0).map((p) => p.pageviews)).toEqual([2, 1]);
    const days = (await stats.series("s1", kolkata, now)).filter((p) => p.pageviews > 0);
    expect(days.map((p) => [p.t, p.pageviews, p.visitors])).toEqual([
      ["2026-12-02T18:30:00.000Z", 1, 1],
      ["2026-12-03T18:30:00.000Z", 2, 1],
    ]);
    expect((await stats.engagement("s1", kolkata)).sessions).toBe(3);
  });
});
