import type { DateRange } from "../range";
import { VITALS_DIMENSIONS, type VitalMetric, type VitalScore, type VitalsDimension, type VitalsPoint, type VitalsRow, type VitalsStats } from "../stats/vitals";

export const VITALS_ROWS = 10;

export interface VitalsReport {
  metric: VitalMetric;
  summary: Record<VitalMetric, VitalScore>;
  series: VitalsPoint[];
  breakdowns: Record<VitalsDimension, VitalsRow[]>;
  /** Page loads with any metric: none means the add-on isn't installed (or nobody visited). */
  pageLoads: number;
}

/** Everything the Web vitals page shows for one metric: all five scores, the metric's trend, and where it is slow. */
export async function loadVitalsReport(stats: VitalsStats, siteId: string, range: DateRange, metric: VitalMetric, now: Date = new Date()): Promise<VitalsReport> {
  const [summary, series, ...rows] = await Promise.all([
    stats.vitalsSummary(siteId, range),
    stats.vitalsSeries(siteId, range, metric, now),
    ...VITALS_DIMENSIONS.map((d) => stats.vitalsBreakdown(siteId, range, d, metric, VITALS_ROWS)),
  ]);
  const breakdowns = Object.fromEntries(VITALS_DIMENSIONS.map((d, i) => [d, rows[i]!])) as Record<VitalsDimension, VitalsRow[]>;
  // TTFB is measured on almost every load, but take the most measured metric in case it isn't.
  const pageLoads = Math.max(...Object.values(summary).map((s) => s.samples));
  return { metric, summary, series, breakdowns, pageLoads };
}
