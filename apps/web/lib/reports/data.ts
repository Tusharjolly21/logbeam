import { revenueKpis, type RevenueKpis } from "../revenue/kpis";
import type { RevenueStats } from "../revenue/types";
import type { Engagement } from "../stats/sessions";
import type { EngagementStats, Row, StatsSource, Summary } from "../stats/types";
import type { ReportPeriod } from "./period";

/** How many rows the top pages and top sources lists show. */
export const REPORT_LIST_ROWS = 5;

/** Everything one report shows, for one site and period. */
export interface ReportData {
  summary: Summary;
  previous: Summary;
  engagement: Engagement;
  previousEngagement: Engagement;
  /** Null when the site had no revenue in either period (the tiles are then left out). */
  revenue: RevenueKpis | null;
  pages: Row[];
  sources: Row[];
}

export type ReportStats = StatsSource & EngagementStats & Pick<RevenueStats, "revenueSummary">;

/** The numbers for a report, read the same way the overview reads them, in parallel. */
export async function loadReportData(stats: ReportStats, siteId: string, period: ReportPeriod): Promise<ReportData> {
  const { range, previous: before } = period;
  const [summary, previous, engagement, previousEngagement, pages, sources, revenueNow, revenueBefore] = await Promise.all([
    stats.summary(siteId, range),
    stats.summary(siteId, before),
    stats.engagement(siteId, range),
    stats.engagement(siteId, before),
    stats.breakdown(siteId, range, "page", REPORT_LIST_ROWS),
    stats.breakdown(siteId, range, "source", REPORT_LIST_ROWS),
    stats.revenueSummary(siteId, range),
    stats.revenueSummary(siteId, before),
  ]);
  return {
    summary,
    previous,
    engagement,
    previousEngagement,
    revenue: revenueKpis(revenueNow, revenueBefore, summary.visitors, previous.visitors),
    pages,
    sources,
  };
}

/** A site with no page views in the period or the one before has nothing to report: no email goes out. */
export function hasTraffic(data: ReportData): boolean {
  return data.summary.pageviews > 0 || data.previous.pageviews > 0;
}
