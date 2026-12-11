import { withPublicDemo } from "../demo/public-demo";
import { previousRange, type DateRange } from "../range";
import { ClickHouseStats } from "./clickhouse";
import { demoProductHuntVisits } from "../launches/demo";
import { demoEvents } from "./demo";
import { demoAiVisits } from "../ai-search/demo";
import { MemoryStats } from "./memory";
import { latestRates } from "../revenue/rates";
import { withImported } from "./imported";
import { ClickHouseImported } from "./imported-sources";
import type { Dimension } from "./dimensions";
import type { Filter } from "./filters";
import type { AnalyticsStore, EngagementStats, Overview, Row, StatsSource } from "./types";

export { DIMENSIONS, isDimension, type Dimension } from "./dimensions";
export { filterFor, filterKey, filterParam, filterPatch, filterValueParam, parseFilters, type Filter, type FilterDimension, type FilterOp } from "./filters";
export type { ReturningSplit, Cohort } from "./returning";
export type { ActivityStats, AnalyticsStore, EngagementStats, EventRow, EventStats, FunnelStats, GoalDetail, GoalResult, GoalStats, Overview, Point, Row, StatsSource, Summary, VisitorStats } from "./types";

let source: AnalyticsStore | null = null;

/**
 * ClickHouse when CLICKHOUSE_URL is set, with imported daily totals added (imported.ts); generated sample
 * data when LOGBEAM_DEMO_DATA=1.
 */
export function getStatsSource(env: NodeJS.ProcessEnv = process.env): AnalyticsStore {
  if (source) return source;
  if (env.CLICKHOUSE_URL) source = withPublicDemo<AnalyticsStore>(withImported(ClickHouseStats.fromEnv(env), ClickHouseImported.fromEnv(env)), sampleStats, env);
  else if (env.LOGBEAM_DEMO_DATA === "1") source = everySiteIsDemo(sampleStats());
  else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return source;
}

/** Everything the overview page needs, fetched in parallel. `dimensions` are the breakdowns on screen; `filters` narrow all of it. */
export async function loadOverview(
  stats: StatsSource & EngagementStats,
  siteId: string,
  range: DateRange,
  dimensions: readonly Dimension[],
  limit = 10,
  now: Date = new Date(),
  filters: readonly Filter[] = [],
): Promise<Overview> {
  const unique = [...new Set(dimensions)];
  const before = previousRange(range, now);
  const [summary, previous, engagement, previousEngagement, series, ...rows] = await Promise.all([
    stats.summary(siteId, range, filters),
    stats.summary(siteId, before, filters),
    stats.engagement(siteId, range, filters),
    stats.engagement(siteId, before, filters),
    stats.series(siteId, range, now, filters),
    ...unique.map((d) => stats.breakdown(siteId, range, d, limit, filters)),
  ]);
  const breakdowns: Partial<Record<Dimension, Row[]>> = {};
  unique.forEach((d, i) => (breakdowns[d] = rows[i]));
  return { summary, previous, engagement, previousEngagement, series, breakdowns };
}

/** The generated sample data, for demo mode and the public demo. */
function sampleStats(): AnalyticsStore {
  return new MemoryStats([...demoEvents("demo"), ...demoAiVisits("demo"), ...demoProductHuntVisits("demo")], latestRates);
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
