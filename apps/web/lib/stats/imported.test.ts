import { describe, expect, it } from "vitest";
import { previousRange, resolveRange, spanRange, wholeDays } from "../range";
import { addEngagement, addSeries, mergeRows, withImported } from "./imported";
import { MemoryImported, type ImportedDailyRow } from "./imported-sources";
import { MemoryStats, type StoredEvent } from "./memory";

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

const day = (date: string, dimension: string, key: string, visitors: number, more: Partial<ImportedDailyRow> = {}): ImportedDailyRow => ({
  siteId: "s1",
  importId: "imp_1",
  date,
  dimension,
  key,
  visitors,
  pageviews: visitors * 2,
  visits: visitors,
  bounces: 0,
  visitDuration: 0,
  events: 0,
  ...more,
});

describe("wholeDays", () => {
  it("is the local days a range covers from start to end", () => {
    expect(wholeDays(resolveRange({ range: "7d" }, new Date("2026-12-08T10:00:00Z")))).toEqual({ first: "2026-12-02", last: "2026-12-08" });
    expect(wholeDays(resolveRange({ range: "7d" }, new Date("2026-12-08T10:00:00Z"), "Asia/Kolkata"))).toEqual({ first: "2026-12-02", last: "2026-12-08" });
  });

  it("leaves out days the range only touches", () => {
    const now = new Date("2026-12-08T10:00:00Z");
    // "Last 7 days" compares with the same elapsed time before it, which ends part way into a day.
    expect(wholeDays(previousRange(resolveRange({ range: "7d" }, now), now))).toEqual({ first: "2026-11-25", last: "2026-11-30" });
    expect(wholeDays(spanRange(new Date("2026-12-01T06:00:00Z"), new Date("2026-12-02T06:00:00Z")))).toBeNull();
    expect(wholeDays(spanRange(new Date("2026-12-01T06:00:00Z"), new Date("2026-12-03T06:00:00Z")))).toEqual({ first: "2026-12-02", last: "2026-12-02" });
  });
});

describe("withImported", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  const stats = new MemoryStats([
    ev("2026-12-07T09:00:00Z", "a", { referrer: "google.com", path: "/pricing" }),
    ev("2026-12-07T09:05:00Z", "a", { path: "/docs" }),
    ev("2026-12-07T10:00:00Z", "b", { type: "event", name: "Signup" }),
  ]);
  const imported = new MemoryImported([
    day("2026-12-03", "total", "", 10, { visits: 12, bounces: 4, visitDuration: 400 }),
    day("2026-12-04", "total", "", 5, { visits: 5, bounces: 1, visitDuration: 100 }),
    day("2026-12-03", "page", "/pricing", 6),
    day("2026-12-04", "page", "/blog", 9),
    day("2026-12-03", "source", "google.com", 3),
    day("2026-12-03", "source", "chatgpt.com", 2),
    day("2026-12-03", "event", "Signup", 2, { events: 3 }),
    day("2026-11-01", "total", "", 99), // outside the range
    { ...day("2026-12-03", "total", "", 50), siteId: "other" },
  ]);
  const store = withImported(stats, imported);
  const week = resolveRange({ range: "7d" }, now);

  it("adds imported days to totals, the chart and breakdowns", async () => {
    expect(await stats.summary("s1", week)).toEqual({ pageviews: 2, visitors: 1 });
    expect(await store.summary("s1", week)).toEqual({ pageviews: 32, visitors: 16 });
    const series = await store.series("s1", week, now);
    expect(series.find((p) => p.t.startsWith("2026-12-03"))).toMatchObject({ pageviews: 20, visitors: 10 });
    expect(series.find((p) => p.t.startsWith("2026-12-07"))).toMatchObject({ pageviews: 2, visitors: 1 });
    expect(await store.breakdown("s1", week, "page", 10)).toEqual([
      { key: "/blog", pageviews: 18, visitors: 9 },
      { key: "/pricing", pageviews: 13, visitors: 7 },
      { key: "/docs", pageviews: 1, visitors: 1 },
    ]);
    expect(await store.breakdown("s1", week, "source", 1)).toEqual([{ key: "google.com", pageviews: 8, visitors: 4 }]);
    expect(await store.breakdown("s1", week, "ai_source", 10)).toEqual([{ key: "chatgpt.com", pageviews: 4, visitors: 2 }]);
    expect(await store.eventNames("s1", week, 10)).toEqual([{ key: "Signup", events: 4, visitors: 3 }]);
  });

  it("adds each imported day to the week that holds it", async () => {
    // Dec 2 to Dec 8 by week: the part week Wed Dec 2 to Sun Dec 6, then the week from Monday Dec 7.
    const weeks = { ...week, interval: "week" as const };
    const series = await store.series("s1", weeks, now);
    expect(series).toEqual([
      { t: "2026-12-02T00:00:00.000Z", pageviews: 30, visitors: 15 },
      { t: "2026-12-07T00:00:00.000Z", pageviews: 2, visitors: 1 },
    ]);
  });

  it("adds imported visits to engagement", async () => {
    // Collected: a (two page views, 300 s apart) and b (one custom event). Imported: 17 visits, 5 bounced.
    expect(await store.engagement("s1", week)).toEqual({ sessions: 19, bounces: 5, medianDurationSeconds: 300 });
  });

  it("uses collected events only where imported totals cannot answer", async () => {
    const filtered = [{ dimension: "page" as const, value: "/pricing" }];
    expect(await store.summary("s1", week, filtered)).toEqual(await stats.summary("s1", week, filtered));
    expect(await store.breakdown("s1", week, "hostname", 10)).toEqual(await stats.breakdown("s1", week, "hostname", 10));
    const yesterday = resolveRange({ range: "yesterday" }, now);
    expect(await store.series("s1", yesterday, now)).toEqual(await stats.series("s1", yesterday, now));
    const today = resolveRange({ range: "today" }, now);
    expect(await store.summary("s1", today)).toEqual(await stats.summary("s1", today));
  });

  it("passes every other call through", async () => {
    expect(await store.visitors("s1", week, 10, 0)).toEqual(await stats.visitors("s1", week, 10, 0));
    expect(await store.goalConversions("s1", week, [])).toEqual([]);
  });
});

describe("merging", () => {
  it("sums rows by key and ranks them like the stores do", () => {
    expect(mergeRows([{ key: "b", pageviews: 1, visitors: 2 }], [{ key: "a", pageviews: 1, visitors: 1 }, { key: "b", pageviews: 1, visitors: 0 }, { key: "c", pageviews: 3, visitors: 2 }], 2)).toEqual([
      { key: "c", pageviews: 3, visitors: 2 },
      { key: "b", pageviews: 2, visitors: 2 },
    ]);
  });

  it("keeps LogBeam's median and falls back to the imported mean of visits that did not bounce", () => {
    const totals = { visitors: 3, pageviews: 3, visits: 4, bounces: 2, visitDuration: 90 };
    expect(addEngagement({ sessions: 1, bounces: 0, medianDurationSeconds: 12 }, totals)).toEqual({ sessions: 5, bounces: 2, medianDurationSeconds: 12 });
    expect(addEngagement({ sessions: 0, bounces: 0, medianDurationSeconds: null }, totals)).toEqual({ sessions: 4, bounces: 2, medianDurationSeconds: 45 });
    expect(addEngagement({ sessions: 0, bounces: 0, medianDurationSeconds: null }, { ...totals, bounces: 4 }).medianDurationSeconds).toBeNull();
  });
});

describe("addSeries", () => {
  const point = (t: string) => ({ t, pageviews: 1, visitors: 1 });
  it("sums imported days into month points in the site's time zone and skips days before the chart", () => {
    const months = [point("2026-10-31T18:30:00.000Z"), point("2026-11-30T18:30:00.000Z")];
    const daily = [
      { date: "2026-10-31", pageviews: 50, visitors: 50 },
      { date: "2026-11-01", pageviews: 4, visitors: 2 },
      { date: "2026-11-30", pageviews: 6, visitors: 3 },
      { date: "2026-12-02", pageviews: 8, visitors: 4 },
    ];
    expect(addSeries(months, daily, "Asia/Kolkata")).toEqual([
      { t: "2026-10-31T18:30:00.000Z", pageviews: 11, visitors: 6 },
      { t: "2026-11-30T18:30:00.000Z", pageviews: 9, visitors: 5 },
    ]);
    expect(months[0]!.pageviews).toBe(1);
  });
});
