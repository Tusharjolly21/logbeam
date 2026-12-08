import { readFileSync } from "node:fs";
import { createClient } from "@clickhouse/client-web";
import { beforeAll, describe, expect, it } from "vitest";
import { previousRange, resolveRange } from "../range";
import { ClickHouseCrawlerStats } from "./clickhouse";
import { demoCrawlerEvents } from "./demo";
import { MemoryCrawlerStats } from "./memory";
import { PURPOSES, type CrawlerFilter } from "./types";

/**
 * Runs ClickHouseCrawlerStats and MemoryCrawlerStats on the same requests and requires the same
 * answers. Needs a throwaway ClickHouse server: it drops and recreates logbeam.crawler_requests.
 *
 *   CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
 *
 * CI sets it (a ClickHouse service in .github/workflows/ci.yml); skipped locally when it is not set.
 */
const url = process.env.CLICKHOUSE_PARITY_URL;
const now = new Date("2026-12-07T09:30:00Z");
const SITE = "demo";

describe.skipIf(!url)("ClickHouseCrawlerStats matches MemoryCrawlerStats", () => {
  const events = demoCrawlerEvents(SITE, now);
  const memory = new MemoryCrawlerStats(events);
  let ch: ClickHouseCrawlerStats;

  beforeAll(async () => {
    const admin = createClient({ url, database: "default" });
    await admin.command({ query: "DROP TABLE IF EXISTS logbeam.crawler_requests" });
    await admin.command({ query: "CREATE DATABASE IF NOT EXISTS logbeam" });
    const ddl = readFileSync(new URL("../../../../db/clickhouse/002_crawler_requests.sql", import.meta.url), "utf8");
    for (const stmt of ddl.split(";").map((s) => s.trim()).filter(Boolean)) await admin.command({ query: stmt });
    const rows = events.map((e) => ({ event_id: e.eventId, site_id: e.siteId, ts: e.ts, host: e.host, path: e.path, provider: e.provider, crawler: e.crawler, purpose: e.purpose, status: 200 }));
    // A retried batch repeats rows; both stores must count each request once.
    await admin.insert({ table: "logbeam.crawler_requests", values: [...rows, ...rows.slice(0, 40)], format: "JSONEachRow", clickhouse_settings: { date_time_input_format: "best_effort" } });
    await admin.close();
    ch = ClickHouseCrawlerStats.fromEnv({ ...process.env, CLICKHOUSE_URL: url, CLICKHOUSE_DATABASE: "logbeam" });
  }, 120_000);

  const filters: [string, CrawlerFilter][] = [
    ["no filter", {}],
    ...PURPOSES.map((p): [string, CrawlerFilter] => [`purpose ${p}`, { purpose: p }]),
    ["provider OpenAI", { provider: "OpenAI" }],
    ["fetches by Anthropic", { purpose: "fetch", provider: "Anthropic" }],
  ];
  const ranges = [
    ...["24h", "today", "yesterday", "7d", "30d", "90d"].map((range) => [range, resolveRange({ range }, now)] as const),
    // Days and hours in a site's own time zone, including a half-hour one.
    ...["today", "7d"].flatMap((range) => ["Asia/Kolkata", "America/New_York"].map((zone) => [`${range} in ${zone}`, resolveRange({ range }, now, zone)] as const)),
  ];

  it.each(ranges.flatMap(([label, r]) => filters.map(([name, f]) => [label, name, r, f] as const)))("report over %s with %s", async (_r, _f, range, filter) => {
    const previous = previousRange(range, now);
    const expected = await memory.report(SITE, range, previous, filter, now);
    expect(expected.series.length).toBeGreaterThan(0);
    expect(await ch.report(SITE, range, previous, filter, now)).toEqual(expected);
  });

  it.each(ranges)("pages over %s", async (_label, range) => {
    const expected = await memory.pages(SITE, range, 500);
    expect(expected.length).toBeGreaterThan(0);
    expect(await ch.pages(SITE, range, 500)).toEqual(expected);
    expect(await ch.pages(SITE, range, 5)).toEqual(expected.slice(0, 5));
  });
});
