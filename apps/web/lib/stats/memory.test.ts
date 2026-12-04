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
  host: "example.com",
  path,
  referrer,
  utm: {},
  country: "",
  device: "",
  browser: "",
  os: "",
  visitor_id: visitor,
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

describe("demoEvents", () => {
  it("is deterministic and only contains pageviews before now", () => {
    const a = demoEvents("s1", now, 10);
    expect(a.length).toBeGreaterThan(500);
    expect(demoEvents("s1", now, 10)).toEqual(a);
    expect(a.every((e) => Date.parse(e.ts) < now.getTime())).toBe(true);
  });
});
