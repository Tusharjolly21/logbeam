import { previousRange, type DateRange } from "../range";
import { ClickHouseStats } from "./clickhouse";
import { demoEvents } from "./demo";
import { MemoryStats } from "./memory";
import type { Dimension } from "./dimensions";
import type { AnalyticsStore, EngagementStats, Overview, Row, StatsSource } from "./types";

export { DIMENSIONS, isDimension, type Dimension } from "./dimensions";
export type { ActivityStats, AnalyticsStore, EngagementStats, EventRow, EventStats, FunnelStats, GoalResult, GoalStats, Overview, Point, Row, StatsSource, Summary, VisitorStats } from "./types";

let source: AnalyticsStore | null = null;

/** ClickHouse when CLICKHOUSE_URL is set, generated sample data when LOGBEAM_DEMO_DATA=1. */
export function getStatsSource(env: NodeJS.ProcessEnv = process.env): AnalyticsStore {
  if (source) return source;
  if (env.CLICKHOUSE_URL) source = ClickHouseStats.fromEnv(env);
  else if (env.LOGBEAM_DEMO_DATA === "1") source = everySiteIsDemo(new MemoryStats(demoEvents("demo")));
  else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return source;
}

/** Everything the overview page needs, fetched in parallel. `dimensions` are the breakdowns on screen. */
export async function loadOverview(
  stats: StatsSource & EngagementStats,
  siteId: string,
  range: DateRange,
  dimensions: readonly Dimension[],
  limit = 10,
  now: Date = new Date(),
): Promise<Overview> {
  const unique = [...new Set(dimensions)];
  const before = previousRange(range, now);
  const [summary, previous, engagement, previousEngagement, series, ...rows] = await Promise.all([
    stats.summary(siteId, range),
    stats.summary(siteId, before),
    stats.engagement(siteId, range),
    stats.engagement(siteId, before),
    stats.series(siteId, range, now),
    ...unique.map((d) => stats.breakdown(siteId, range, d, limit)),
  ]);
  const breakdowns: Partial<Record<Dimension, Row[]>> = {};
  unique.forEach((d, i) => (breakdowns[d] = rows[i]));
  return { summary, previous, engagement, previousEngagement, series, breakdowns };
}

/** Demo mode: every site shows the same generated data, whatever its id. */
function everySiteIsDemo<T extends object>(inner: T): T {
  return new Proxy(inner, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? (_siteId: string, ...rest: unknown[]) => value.call(target, "demo", ...rest) : value;
    },
  });
}
