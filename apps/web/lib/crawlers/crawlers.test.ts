import { describe, expect, it } from "vitest";
import { previousRange, resolveRange } from "../range";
import { demoCrawlerEvents } from "./demo";
import { ClickHouseCrawlerStats } from "./clickhouse";
import { MemoryCrawlerStats, type CrawlerEvent } from "./memory";
import { fillCrawlerSeries } from "./series";
import { isPurpose } from "./types";

const now = new Date("2026-12-05T15:30:00Z");
const range = resolveRange({ range: "7d" }, now);
const before = previousRange(range, now);

const ev = (id: string, ts: string, over: Partial<CrawlerEvent> = {}): CrawlerEvent => ({
  eventId: id, siteId: "s1", ts, host: "example.com", path: "/", provider: "OpenAI", crawler: "GPTBot", purpose: "training", ...over,
});

const events = [
  ev("1", "2026-12-05T10:00:00Z"),
  ev("1", "2026-12-05T10:00:00Z"), // retry of the same request
  ev("2", "2026-12-05T11:00:00Z", { path: "/pricing", provider: "Anthropic", crawler: "ClaudeBot" }),
  ev("3", "2026-12-04T11:00:00Z", { path: "/pricing", provider: "Anthropic", crawler: "Claude-User", purpose: "fetch" }),
  ev("4", "2026-12-04T12:00:00Z", { path: "/pricing", provider: "Anthropic", crawler: "Claude-User", purpose: "fetch" }),
  ev("5", "2026-11-25T12:00:00Z"), // previous period
  ev("6", "2026-12-05T10:00:00Z", { siteId: "other" }),
];

describe("MemoryCrawlerStats", () => {
  const stats = new MemoryCrawlerStats(events);

  it("counts distinct requests, pages and providers for the site and range", async () => {
    const r = await stats.report("s1", range, before, {}, now);
    expect(r.requests).toBe(4);
    expect(r.previousRequests).toBe(1);
    expect(r.pages).toBe(2);
    expect(r.providers).toBe(2);
    expect(r.providerNames).toEqual(["Anthropic", "OpenAI"]);
  });

  it("groups rows by page, crawler and purpose, busiest first, with the latest time", async () => {
    const { rows } = await stats.report("s1", range, before, {}, now);
    expect(rows[0]).toMatchObject({ path: "/pricing", crawler: "Claude-User", purpose: "fetch", requests: 2, lastSeen: "2026-12-04T12:00:00Z" });
    expect(rows.map((r) => `${r.path}:${r.crawler}:${r.requests}`).sort()).toEqual(["/:GPTBot:1", "/pricing:Claude-User:2", "/pricing:ClaudeBot:1"]);
  });

  it("filters by purpose and provider, and keeps the provider list for the picker", async () => {
    const purpose = await stats.report("s1", range, before, { purpose: "fetch" }, now);
    expect(purpose.requests).toBe(2);
    expect(purpose.providerNames).toEqual(["Anthropic"]);
    const provider = await stats.report("s1", range, before, { provider: "OpenAI" }, now);
    expect(provider.requests).toBe(1);
    expect(provider.providerNames).toEqual(["Anthropic", "OpenAI"]);
  });

  it("buckets the series by day and purpose, with zero days filled", async () => {
    const { series } = await stats.report("s1", range, before, {}, now);
    expect(series).toHaveLength(7);
    expect(series.find((p) => p.t === "2026-12-05T00:00:00.000Z")?.counts).toEqual({ fetch: 0, indexing: 0, training: 2, general: 0 });
    expect(series.find((p) => p.t === "2026-12-04T00:00:00.000Z")?.counts.fetch).toBe(2);
    expect(series.find((p) => p.t === "2026-11-30T00:00:00.000Z")?.counts).toEqual({ fetch: 0, indexing: 0, training: 0, general: 0 });
  });

  it("returns an empty report for a site with no requests", async () => {
    const r = await stats.report("nobody", range, before, {}, now);
    expect(r).toMatchObject({ requests: 0, pages: 0, providers: 0, rows: [] });
  });
});

describe("fillCrawlerSeries", () => {
  it("ignores unknown purposes and buckets outside the range", () => {
    const s = fillCrawlerSeries(range, [{ t: "2026-12-05T00:00:00Z", purpose: "bogus", requests: 5 }, { t: "2020-01-01T00:00:00Z", purpose: "fetch", requests: 5 }], now);
    expect(s.every((p) => Object.values(p.counts).every((n) => n === 0))).toBe(true);
  });
});

describe("demoCrawlerEvents", () => {
  it("is deterministic, stays in the past, and uses valid purposes", () => {
    const a = demoCrawlerEvents("demo", now);
    expect(a).toEqual(demoCrawlerEvents("demo", now));
    expect(a.length).toBeGreaterThan(1000);
    expect(a.every((e) => Date.parse(e.ts) < now.getTime() && isPurpose(e.purpose))).toBe(true);
    expect(new Set(a.map((e) => e.eventId)).size).toBe(a.length);
  });
});

describe("lastRequestAt", () => {
  it("is the newest request of the site, whatever the period, or null for a site with none", async () => {
    const stats = new MemoryCrawlerStats(events);
    expect(await stats.lastRequestAt("s1")).toEqual(new Date("2026-12-05T11:00:00Z"));
    expect(await stats.lastRequestAt("missing")).toBeNull();
  });

  it("reads one row in key order on ClickHouse, with the site bound as a parameter", async () => {
    const calls: { query: string; query_params: Record<string, unknown> }[] = [];
    const client = {
      query: async (args: (typeof calls)[number]) => {
        calls.push(args);
        return { json: async () => [{ ts_ms: String(Date.parse("2026-12-09T08:00:00Z")) }] };
      },
    } as unknown as ConstructorParameters<typeof ClickHouseCrawlerStats>[0];
    expect(await new ClickHouseCrawlerStats(client).lastRequestAt("s1")).toEqual(new Date("2026-12-09T08:00:00Z"));
    expect(calls[0]!.query).toMatch(/WHERE site_id = \{site:String\} ORDER BY ts DESC LIMIT 1/);
    expect(calls[0]!.query_params).toEqual({ site: "s1" });
  });
});
