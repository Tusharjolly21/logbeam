import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "./memory";

const now = new Date("2026-12-04T15:30:00Z");
let n = 0;
const ev = (ts: string, visitor: string, path: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `id-${++n}`,
  site_id: "s1",
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path,
  referrer: "",
  utm: {},
  country: "IN",
  device: "desktop",
  browser: "Chrome",
  os: "macOS",
  visitor_id: visitor,
  props: "{}",
  ...extra,
});
const signup = (ts: string, visitor: string, path: string, extra: Partial<StoredEvent> = {}) => ev(ts, visitor, path, { type: "event", name: "signup", ...extra });

describe("MemoryStats.eventDetail", () => {
  const retried = signup("2026-12-04T09:05:00Z", "b", "/pricing", { device: "mobile", country: "US", props: '{"plan":"pro"}' });
  const events = [
    ev("2026-12-03T10:00:00Z", "a", "/", { referrer: "www.google.com" }),
    signup("2026-12-03T10:02:00Z", "a", "/signup", { props: '{"plan":"free"}' }),
    signup("2026-12-03T10:03:00Z", "a", "/signup", { props: '{"plan":"free"}' }),
    ev("2026-12-04T09:00:00Z", "b", "/pricing"),
    retried,
    { ...retried },
    // An event with no page view in its visit counts under direct.
    signup("2026-12-04T11:00:00Z", "c", "/app"),
    // Other events, sites and periods are left out.
    ev("2026-12-04T11:00:00Z", "c", "/app", { type: "event", name: "logout" }),
    signup("2026-12-04T11:00:00Z", "c", "/app", { site_id: "other" }),
    signup("2026-11-20T11:00:00Z", "d", "/old"),
  ];
  const stats = new MemoryStats(events);
  const range = resolveRange({ range: "7d" }, now);

  it("totals, pages, audience and the chart", async () => {
    const d = await stats.eventDetail("s1", range, "signup", 10, 10, now);
    expect([d.events, d.visitors]).toEqual([4, 3]);
    expect(d.pages).toEqual([
      { key: "/signup", events: 2, visitors: 1 },
      { key: "/app", events: 1, visitors: 1 },
      { key: "/pricing", events: 1, visitors: 1 },
    ]);
    expect(d.devices).toEqual([
      { key: "desktop", events: 3, visitors: 2 },
      { key: "mobile", events: 1, visitors: 1 },
    ]);
    expect(d.series).toHaveLength(7);
    expect(d.series.at(-1)).toEqual({ t: "2026-12-04T00:00:00.000Z", events: 2 });
    expect(d.series.at(-2)).toEqual({ t: "2026-12-03T00:00:00.000Z", events: 2 });
  });

  it("sources come from the first page view of the visit", async () => {
    const d = await stats.eventDetail("s1", range, "signup", 10, 10, now);
    expect(d.sources).toEqual([
      { key: "", events: 2, visitors: 2 },
      { key: "www.google.com", events: 2, visitors: 1 },
    ]);
  });

  it("recent occurrences are newest first, once each, with their properties", async () => {
    const d = await stats.eventDetail("s1", range, "signup", 10, 2, now);
    expect(d.recent).toEqual([
      { id: events[6]!.event_id, ts: "2026-12-04T11:00:00.000Z", visitorId: "c", path: "/app", props: {} },
      { id: retried.event_id, ts: "2026-12-04T09:05:00.000Z", visitorId: "b", path: "/pricing", props: { plan: "pro" } },
    ]);
  });

  it("an unknown event is empty", async () => {
    const d = await stats.eventDetail("s1", range, "nope", 10, 10, now);
    expect([d.events, d.visitors, d.pages, d.sources, d.recent]).toEqual([0, 0, [], [], []]);
    expect(d.series.every((p) => p.events === 0)).toBe(true);
  });
});
