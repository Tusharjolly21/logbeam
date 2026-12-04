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
    expect(await stats.topPages("s1", range, 10)).toEqual([
      { key: "/", pageviews: 3, visitors: 3 },
      { key: "/pricing", pageviews: 1, visitors: 1 },
    ]);
    // Entry source per visitor-day: a came from Google on Dec 3 (2 views), b from x.com, a direct on Dec 4.
    expect(await stats.topReferrers("s1", range, 10)).toEqual([
      { key: "www.google.com", pageviews: 2, visitors: 1 },
      { key: "", pageviews: 1, visitors: 1 },
      { key: "x.com", pageviews: 1, visitors: 1 },
    ]);
    expect(await stats.topReferrers("s1", range, 1)).toHaveLength(1);
  });

  it("loads the previous period for comparison", async () => {
    const o = await loadOverview(stats, "s1", range, 10, now);
    expect(o.previous).toEqual({ pageviews: 1, visitors: 1 });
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
