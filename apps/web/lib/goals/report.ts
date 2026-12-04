import type { DateRange } from "../range";
import type { GoalStats, StatsSource } from "../stats/types";
import type { Goal } from "./types";

export interface GoalReportRow extends Goal {
  visitors: number;
  conversions: number;
  /** Converting visitors / all visitors, 0..1. Null when the range has no visitors. */
  rate: number | null;
}

export interface GoalsReport {
  totalVisitors: number;
  rows: GoalReportRow[];
}

/** Conversions for every goal of a site, plus conversion rate against all visitors in the range. */
export async function loadGoalsReport(stats: StatsSource & GoalStats, goals: Goal[], siteId: string, range: DateRange): Promise<GoalsReport> {
  const [summary, results] = await Promise.all([stats.summary(siteId, range), stats.goalConversions(siteId, range, goals)]);
  const total = summary.visitors;
  return {
    totalVisitors: total,
    rows: goals.map((g, i) => {
      const r = results[i] ?? { visitors: 0, conversions: 0 };
      // Event-only visitors are not in the page view total; cap at 100% rather than show 104%.
      return { ...g, ...r, rate: total > 0 ? Math.min(1, r.visitors / total) : null };
    }),
  };
}
