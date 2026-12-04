import { previousRange, type DateRange } from "../range";
import { ClickHouseStats } from "./clickhouse";
import { demoEvents } from "./demo";
import { MemoryStats } from "./memory";
import type { Overview, StatsSource } from "./types";

export type { Overview, Point, Row, StatsSource, Summary } from "./types";

let source: StatsSource | null = null;

/** ClickHouse when CLICKHOUSE_URL is set, generated sample data when LOGBEAM_DEMO_DATA=1. */
export function getStatsSource(env: NodeJS.ProcessEnv = process.env): StatsSource {
  if (source) return source;
  if (env.CLICKHOUSE_URL) source = ClickHouseStats.fromEnv(env);
  else if (env.LOGBEAM_DEMO_DATA === "1") source = new MemoryStats(demoEvents(env.LOGBEAM_SITE_ID ?? "demo"));
  else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return source;
}

export async function loadOverview(stats: StatsSource, siteId: string, range: DateRange, limit = 10, now: Date = new Date()): Promise<Overview> {
  const [summary, previous, series, topPages, topReferrers] = await Promise.all([
    stats.summary(siteId, range),
    stats.summary(siteId, previousRange(range, now)),
    stats.series(siteId, range, now),
    stats.topPages(siteId, range, limit),
    stats.topReferrers(siteId, range, limit),
  ]);
  return { summary, previous, series, topPages, topReferrers };
}
