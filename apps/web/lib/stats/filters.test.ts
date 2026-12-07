import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { filterFor, parseFilters } from "./filters";
import { MemoryStats, type StoredEvent } from "./memory";

const now = new Date("2026-12-04T15:30:00Z");
let n = 0;
const pv = (ts: string, visitor: string, path: string, referrer = "", extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `id-${++n}`,
  site_id: "s1",
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path,
  referrer,
  utm: {},
  country: "IN",
  device: "desktop",
  browser: "Chrome",
  os: "macOS",
  visitor_id: visitor,
  props: "{}",
  ...extra,
});

describe("parseFilters", () => {
  it("reads f_<dimension> params in dimension order and maps (none) to the empty value", () => {
    expect(parseFilters({ f_country: "IN", f_page: "/pricing", f_source: "(none)", range: "7d" })).toEqual([
      { dimension: "page", value: "/pricing" },
      { dimension: "source", value: "" },
      { dimension: "country", value: "IN" },
    ]);
  });

  it("ignores unknown dimensions, ai_source, empty and overlong values", () => {
    expect(parseFilters({ f_colour: "red", f_ai_source: "chatgpt.com", f_page: "", f_os: "x".repeat(513) })).toEqual([]);
  });

  it("turns an AI assistant row into a source filter", () => {
    expect(filterFor("ai_source", "chatgpt.com")).toEqual({ dimension: "source", value: "chatgpt.com" });
    expect(filterFor("browser", "Safari")).toEqual({ dimension: "browser", value: "Safari" });
  });
});

describe("MemoryStats with filters", () => {
  const events = [
    // Visit a: google -> / -> /pricing
    pv("2026-12-03T10:00:00Z", "a", "/", "www.google.com"),
    pv("2026-12-03T10:05:00Z", "a", "/pricing", "example.com"),
    // Visit b: x.com -> /docs, from the US on a phone
    pv("2026-12-03T11:00:00Z", "b", "/docs", "x.com", { country: "US", device: "mobile" }),
    // Visit c: direct -> /pricing -> /docs, plus a custom event
    pv("2026-12-04T09:00:00Z", "c", "/pricing"),
    pv("2026-12-04T09:01:00Z", "c", "/docs"),
    pv("2026-12-04T09:02:00Z", "c", "/docs", "", { type: "event", name: "signup" }),
  ];
  const stats = new MemoryStats(events);
  const range = resolveRange({ range: "7d" }, now);

  it("an entry filter keeps whole visits", async () => {
    const f = [{ dimension: "source", value: "www.google.com" }] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 2, visitors: 1 });
    expect(await stats.breakdown("s1", range, "page", 10, f)).toEqual([
      { key: "/", pageviews: 1, visitors: 1 },
      { key: "/pricing", pageviews: 1, visitors: 1 },
    ]);
  });

  it("the empty value matches direct traffic", async () => {
    expect(await stats.summary("s1", range, [{ dimension: "source", value: "" }])).toEqual({ pageviews: 2, visitors: 1 });
  });

  it("a page filter narrows page views but entry breakdowns and engagement see the whole visits", async () => {
    const f = [{ dimension: "page", value: "/pricing" }] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 2, visitors: 2 });
    expect(await stats.breakdown("s1", range, "page", 10, f)).toEqual([{ key: "/pricing", pageviews: 2, visitors: 2 }]);
    // Visits that saw /pricing came from Google and from nowhere; each counts all its page views.
    expect(await stats.breakdown("s1", range, "source", 10, f)).toEqual([
      { key: "", pageviews: 2, visitors: 1 },
      { key: "www.google.com", pageviews: 2, visitors: 1 },
    ]);
    expect(await stats.breakdown("s1", range, "entry_page", 10, f)).toEqual([
      { key: "/", pageviews: 2, visitors: 1 },
      { key: "/pricing", pageviews: 2, visitors: 1 },
    ]);
    expect((await stats.engagement("s1", range, f)).sessions).toBe(2);
    expect((await stats.engagement("s1", range, f)).bounces).toBe(0);
  });

  it("an exit filter matches the last page view of the visit", async () => {
    expect(await stats.summary("s1", range, [{ dimension: "exit_page", value: "/docs" }])).toEqual({ pageviews: 3, visitors: 2 });
  });

  it("several filters must all hold", async () => {
    const f = [
      { dimension: "page", value: "/docs" },
      { dimension: "country", value: "IN" },
    ] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 1, visitors: 1 });
    const series = await stats.series("s1", range, now, f);
    expect(series.at(-1)).toEqual({ t: "2026-12-04T00:00:00.000Z", pageviews: 1, visitors: 1 });
    expect(series.at(-2)).toMatchObject({ pageviews: 0 });
  });

  it("a filter nothing matches gives zeros", async () => {
    const f = [{ dimension: "browser", value: "Lynx" }] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 0, visitors: 0 });
    expect(await stats.breakdown("s1", range, "source", 10, f)).toEqual([]);
    expect((await stats.engagement("s1", range, f)).sessions).toBe(0);
  });
});
