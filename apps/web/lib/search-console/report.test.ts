import { describe, expect, it, vi } from "vitest";
import type { DateRange } from "../range";
import { cached, CACHE_TTL_MS, createResultCache } from "./cache";
import { demoSearchAnalytics } from "./demo";
import { loadSearchReport, rangeDays } from "./load";
import { addDaysTo, AI_DATA_SINCE, aiShare, buildSearchReport, countryCode, daysBetween, deviceName, intervalFor, lastDayOf, rowViews, seriesOf, totalsOf, type ReportInput } from "./report";
import type { SearchAnalytics, SearchQuery, SearchResult, SearchRow } from "./types";
import { aiComparison, dayLabel, formatPosition, pagePath, rateChange } from "./view";

const row = (key: string, clicks: number, impressions: number, position?: number): SearchRow => ({ keys: [key], clicks, impressions, ...(position === undefined ? {} : { position }) });

describe("Search Console figures", () => {
  it("names countries by their two-letter code", () => {
    expect(countryCode("usa")).toBe("US");
    expect(countryCode("IND")).toBe("IN");
    expect(countryCode("xkk")).toBe("XK");
    expect(countryCode("zzz")).toBe("ZZZ");
  });

  it("names devices in words", () => {
    expect(deviceName("MOBILE")).toBe("Mobile");
    expect(deviceName("DESKTOP")).toBe("Desktop");
    expect(deviceName("TABLET")).toBe("Tablet");
    expect(deviceName("WATCH")).toBe("WATCH");
  });

  it("averages position by impressions, as Search Console does", () => {
    const t = totalsOf([row("a", 10, 100, 2), row("b", 0, 300, 10)]);
    expect(t).toEqual({ clicks: 10, impressions: 400, ctr: 0.025, position: 8 });
  });

  it("has no rate or position without impressions, and no position for AI answers", () => {
    expect(totalsOf([])).toEqual({ clicks: 0, impressions: 0, ctr: null, position: null });
    expect(totalsOf([row("a", 3, 90)]).position).toBeNull();
  });

  it("merges rows that read the same and sorts by clicks", () => {
    const views = rowViews([row("usa", 1, 10, 4), row("gbr", 5, 20, 2), row("USA", 3, 30, 8)], countryCode);
    expect(views.map((v) => [v.key, v.clicks, v.impressions])).toEqual([
      ["GB", 5, 20],
      ["US", 4, 40],
    ]);
    expect(views.find((v) => v.key === "US")?.position).toBe(7);
  });

  it("counts calendar days and picks a bucket size", () => {
    expect(addDaysTo("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysTo("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-01", "2026-12-07")).toBe(7);
    expect(intervalFor(7)).toBe("day");
    expect(intervalFor(93)).toBe("day");
    expect(intervalFor(94)).toBe("week");
    expect(intervalFor(365)).toBe("week");
    expect(intervalFor(372)).toBe("month");
  });

  it("fills days Google left out with zeros and stops at its last answer", () => {
    const s = seriesOf([row("2026-12-01", 2, 20), row("2026-12-03", 4, 40)], "2026-12-01", "2026-12-06", "day", "2026-12-03");
    expect(s).toEqual([
      { day: "2026-12-01", clicks: 2, impressions: 20 },
      { day: "2026-12-02", clicks: 0, impressions: 0 },
      { day: "2026-12-03", clicks: 4, impressions: 40 },
    ]);
  });

  it("runs to the end of the period when Google answered for no day", () => {
    expect(seriesOf([], "2026-12-01", "2026-12-03", "day", null)).toHaveLength(3);
  });

  it("buckets weeks from Monday and months from the first", () => {
    const rows = [row("2026-12-06", 1, 10), row("2026-12-07", 2, 20), row("2026-12-13", 3, 30)];
    expect(seriesOf(rows, "2026-12-06", "2026-12-13", "week", null)).toEqual([
      { day: "2026-11-30", clicks: 1, impressions: 10 },
      { day: "2026-12-07", clicks: 5, impressions: 50 },
    ]);
    expect(seriesOf([row("2026-11-30", 1, 1), row("2026-12-01", 1, 1)], "2026-11-30", "2026-12-01", "month", null).map((p) => p.day)).toEqual(["2026-11-01", "2026-12-01"]);
  });

  it("finds the latest day across results", () => {
    expect(lastDayOf([row("2026-12-01", 0, 1)], [row("2026-12-04", 0, 1)], [])).toBe("2026-12-04");
    expect(lastDayOf([])).toBeNull();
  });
});

describe("the Search report", () => {
  const base: ReportInput = {
    days: { start: "2026-12-01", end: "2026-12-07" },
    previousDays: { start: "2026-11-24", end: "2026-11-30" },
    byDate: [row("2026-12-01", 10, 400, 5), row("2026-12-05", 30, 600, 3)],
    previousByDate: [row("2026-11-24", 8, 500, 6)],
    queries: [row("utm builder", 4, 100, 2)],
    pages: [row("https://example.com/", 9, 200, 1.5)],
    countries: [row("usa", 5, 100, 2), row("ind", 1, 50, 4)],
    devices: [row("MOBILE", 2, 80, 6)],
    ai: { byDate: [row("2026-12-01", 1, 100), row("2026-12-05", 1, 150)], previousByDate: [row("2026-11-25", 1, 90)], pages: [row("https://example.com/blog", 1, 40, 3)] },
    incompleteFrom: "2026-12-06",
  };

  it("sets AI answers beside all of Google Search", () => {
    const r = buildSearchReport(base);
    expect(r.interval).toBe("day");
    expect(r.all.totals).toMatchObject({ clicks: 40, impressions: 1000 });
    expect(r.all.countries.map((c) => c.key)).toEqual(["US", "IN"]);
    expect(r.all.devices[0]?.key).toBe("Mobile");
    expect(r.ai?.totals).toEqual({ clicks: 2, impressions: 250, ctr: 0.008, position: null });
    expect(r.ai?.pages[0]?.position).toBeNull();
    expect(r.ai?.partial).toBe(false);
    expect(aiShare(r)).toBe(0.25);
  });

  it("draws both scopes up to the last day Google has", () => {
    const r = buildSearchReport(base);
    // Dec 6 is still being filled in, so the line reaches it; Dec 7 is not in yet.
    expect(r.all.series.at(-1)?.day).toBe("2026-12-06");
    expect(buildSearchReport({ ...base, incompleteFrom: null }).all.series.at(-1)?.day).toBe("2026-12-05");
    expect(r.ai?.series.map((p) => p.day)).toEqual(r.all.series.map((p) => p.day));
    expect(r.all.previousSeries).toHaveLength(7);
  });

  it("marks days Google is still filling in only inside the period", () => {
    expect(buildSearchReport(base).incompleteFrom).toBe("2026-12-06");
    expect(buildSearchReport({ ...base, incompleteFrom: "2026-12-09" }).incompleteFrom).toBeNull();
  });

  it("says when AI numbers cover only part of the period", () => {
    const r = buildSearchReport({ ...base, days: { start: "2026-05-01", end: "2026-06-30" } });
    expect(r.ai?.partial).toBe(true);
  });

  it("leaves the AI part out when Google has no AI numbers", () => {
    const r = buildSearchReport({ ...base, ai: null });
    expect(r.ai).toBeNull();
    expect(aiShare(r)).toBeNull();
  });
});

describe("loading the Search report", () => {
  const range = (start: string, end: string): DateRange => ({ preset: "custom", start: new Date(start), end: new Date(end), interval: "day", timeZone: "UTC" });

  it("turns a LogBeam range into Google days in the site's time zone", () => {
    expect(rangeDays(range("2026-12-01T00:00:00Z", "2026-12-08T00:00:00Z"))).toEqual({ start: "2026-12-01", end: "2026-12-07" });
    const kolkata = { ...range("2026-11-30T18:30:00Z", "2026-12-07T18:30:00Z"), timeZone: "Asia/Kolkata" };
    expect(rangeDays(kolkata)).toEqual({ start: "2026-12-01", end: "2026-12-07" });
  });

  const recorder = (answer: (q: SearchQuery) => Promise<SearchResult> = async () => ({ rows: [], firstIncompleteDate: null })) => {
    const asked: SearchQuery[] = [];
    const source: SearchAnalytics = { query: (q) => (asked.push(q), answer(q)) };
    return { asked, source };
  };

  it("asks Google for AI answers only from the day it has them", async () => {
    const { asked, source } = recorder();
    await loadSearchReport(source, range("2026-05-01T00:00:00Z", "2026-06-01T00:00:00Z"), range("2026-03-31T00:00:00Z", "2026-05-01T00:00:00Z"));
    const ai = asked.filter((q) => q.scope === "generativeAi");
    // The previous period is wholly before AI numbers: nothing is asked for it.
    expect(ai.map((q) => [q.startDate, q.endDate, q.dimensions[0]])).toEqual([
      [AI_DATA_SINCE, "2026-05-31", "date"],
      [AI_DATA_SINCE, "2026-05-31", "page"],
    ]);
    expect(asked.filter((q) => q.scope === "overall")).toHaveLength(6);
    expect(asked.some((q) => q.scope === "generativeAi" && q.dimensions.includes("query"))).toBe(false);
  });

  it("does not ask for AI answers at all for a period before them", async () => {
    const { asked, source } = recorder();
    const r = await loadSearchReport(source, range("2026-04-01T00:00:00Z", "2026-05-01T00:00:00Z"), range("2026-03-01T00:00:00Z", "2026-04-01T00:00:00Z"));
    expect(asked.every((q) => q.scope === "overall")).toBe(true);
    expect(r.ai).toBeNull();
  });

  it("keeps the report when only the AI part fails", async () => {
    const onAiError = vi.fn();
    const { source } = recorder(async (q) => {
      if (q.scope === "generativeAi") throw new Error("boom");
      return { rows: q.dimensions[0] === "date" ? [row("2026-12-02", 3, 30, 4)] : [], firstIncompleteDate: null };
    });
    const r = await loadSearchReport(source, range("2026-12-01T00:00:00Z", "2026-12-08T00:00:00Z"), range("2026-11-24T00:00:00Z", "2026-12-01T00:00:00Z"), onAiError);
    expect(r.ai).toBeNull();
    expect(r.all.totals.clicks).toBe(3);
    expect(onAiError).toHaveBeenCalledOnce();
  });

  it("fails as a whole when Google Search itself fails", async () => {
    const { source } = recorder(async () => {
      throw new Error("down");
    });
    await expect(loadSearchReport(source, range("2026-12-01T00:00:00Z", "2026-12-08T00:00:00Z"), range("2026-11-24T00:00:00Z", "2026-12-01T00:00:00Z"))).rejects.toThrow("down");
  });
});

describe("the answer cache", () => {
  const q: SearchQuery = { startDate: "2026-12-01", endDate: "2026-12-07", dimensions: ["date"], scope: "overall" };

  it("asks Google once for the same question within ten minutes", async () => {
    let calls = 0;
    let now = 0;
    const source = cached({ query: async () => ({ rows: [row("x", ++calls, 1)], firstIncompleteDate: null }) }, "s1|p", createResultCache(), () => now);
    await source.query(q);
    await source.query({ ...q });
    expect(calls).toBe(1);
    await source.query({ ...q, scope: "generativeAi" });
    expect(calls).toBe(2);
    now = CACHE_TTL_MS + 1;
    await source.query(q);
    expect(calls).toBe(3);
  });

  it("keeps answers apart per site and property", async () => {
    let calls = 0;
    const cache = createResultCache();
    const google: SearchAnalytics = { query: async () => (calls++, { rows: [], firstIncompleteDate: null }) };
    await cached(google, "s1|a", cache).query(q);
    await cached(google, "s2|a", cache).query(q);
    expect(calls).toBe(2);
  });

  it("does not keep failures", async () => {
    let calls = 0;
    const source = cached({ query: () => (++calls === 1 ? Promise.reject(new Error("x")) : Promise.resolve({ rows: [], firstIncompleteDate: null })) }, "s", createResultCache());
    await expect(source.query(q)).rejects.toThrow("x");
    await expect(source.query(q)).resolves.toEqual({ rows: [], firstIncompleteDate: null });
    expect(calls).toBe(2);
  });

  it("drops the oldest answers past its size", () => {
    const cache = createResultCache(CACHE_TTL_MS, 2);
    const v = Promise.resolve({ rows: [], firstIncompleteDate: null });
    cache.set("a", v, 0);
    cache.set("b", v, 0);
    cache.set("c", v, 0);
    expect(cache.get("a", 0)).toBeUndefined();
    expect(cache.get("c", 0)).toBe(v);
  });
});

describe("Search report wording", () => {
  it("shows positions with one decimal and a dash without one", () => {
    expect(formatPosition(3.24)).toBe("3.2");
    expect(formatPosition(null)).toBe("–");
    expect(rateChange(null, 0.1)).toBeNull();
    expect(rateChange(0.2, 0.1)).toBe(100);
  });

  it("shows pages by their path", () => {
    expect(pagePath("https://example.com/blog/x?y=1")).toBe("/blog/x?y=1");
    expect(pagePath("https://example.com")).toBe("/");
    expect(pagePath("not a url")).toBe("not a url");
    expect(dayLabel("2026-12-08")).toBe("Dec 8");
  });

  const report = (all: [number, number], ai: [number, number] | null) => ({
    all: { totals: { clicks: all[0], impressions: all[1] } },
    ai: ai ? { totals: { clicks: ai[0], impressions: ai[1], ctr: ai[1] > 0 ? ai[0] / ai[1] : null } } : null,
  });

  it("compares AI answers with regular results", () => {
    const c = aiComparison(report([110, 3000], [10, 1000]));
    expect(c.regular).toEqual({ clicks: 100, impressions: 2000, ctr: 0.05 });
    expect(c.sentence).toBe("Google showed your site in AI answers 1,000 times. People clicked them 5.0× less often than your regular results.");
  });

  it("says plainly when AI answers did better, about the same, or nothing", () => {
    expect(aiComparison(report([30, 2000], [20, 1000])).sentence).toContain("2.0× more often");
    expect(aiComparison(report([20, 2000], [10, 1000])).sentence).toContain("about as often");
    expect(aiComparison(report([20, 2000], [0, 1])).sentence).toBe("Google showed your site in AI answers once, and nobody clicked through from them.");
    expect(aiComparison(report([20, 2000], null)).sentence).toBe("Google did not show your site in an AI answer in this period.");
  });

  it("never counts below zero when rounding leaves AI above the total", () => {
    expect(aiComparison(report([5, 100], [6, 120])).regular).toEqual({ clicks: 0, impressions: 0, ctr: null });
  });
});

describe("demo Search Console numbers", () => {
  const now = () => new Date("2026-12-10T12:00:00Z");
  const q: SearchQuery = { startDate: "2026-11-01", endDate: "2026-12-10", dimensions: ["date"], scope: "overall" };

  it("gives the same answer to the same question", async () => {
    const demo = demoSearchAnalytics(now);
    expect(await demo.query(q)).toEqual(await demo.query({ ...q }));
  });

  it("lags behind today like Google does", async () => {
    const r = await demoSearchAnalytics(now).query(q);
    expect(r.rows.at(-1)?.keys[0]).toBe("2026-12-09");
    expect(r.firstIncompleteDate).toBe("2026-12-08");
  });

  it("has AI answers only from the day Google has them, smaller than the whole and without position", async () => {
    const demo = demoSearchAnalytics(now);
    const all = await demo.query({ ...q, startDate: "2026-05-01" });
    const ai = await demo.query({ ...q, startDate: "2026-05-01", scope: "generativeAi" });
    expect(ai.rows[0]?.keys[0]).toBe(AI_DATA_SINCE);
    expect(ai.rows.every((r) => r.position === undefined)).toBe(true);
    expect(totalsOf(ai.rows).impressions).toBeLessThan(totalsOf(all.rows).impressions);
  });

  it("refuses AI answers grouped by search, as Google does", async () => {
    await expect(demoSearchAnalytics(now).query({ ...q, dimensions: ["query"], scope: "generativeAi" })).rejects.toThrow();
  });

  it("names countries Search Console's way and pages as full addresses", async () => {
    const demo = demoSearchAnalytics(now);
    const countries = await demo.query({ ...q, dimensions: ["country"] });
    expect(countries.rows[0]?.keys[0]).toBe("usa");
    const pages = await demo.query({ ...q, dimensions: ["page"], rowLimit: 3 });
    expect(pages.rows).toHaveLength(3);
    expect(pages.rows.every((r) => r.keys[0]?.startsWith("https://example.com/"))).toBe(true);
  });
});
