import { previousRange, type DateRange } from "../range";
import { LOOKBACK_DAYS } from "../journeys/load";
import { purchasingJourneys, type PurchasingJourney } from "./journeys";
import type { AttributionBy, AttributionDetail, AttributionRow, RevenueStats, RevenueSummary } from "./types";

/** Bounds the read of buyers' earlier events. */
const MAX_BUYER_EVENTS = 20_000;

export interface RevenueReport {
  summary: RevenueSummary;
  previous: RevenueSummary;
  /** Newest first; may hold one more than `limit` so the page can tell there is more. */
  journeys: PurchasingJourney[];
  attribution: AttributionRow[];
  /** The drill-down of the requested attribution row; null when none was asked for or there is no revenue. */
  detail: AttributionDetail | null;
}

/** Rows per breakdown in a drill-down. */
const DETAIL_ROWS = 10;

/** Revenue in the range and in the period before it, for the change shown next to each figure. */
export async function loadRevenueComparison(
  stats: Pick<RevenueStats, "revenueSummary">,
  siteId: string,
  range: DateRange,
  now: Date = new Date(),
): Promise<{ current: RevenueSummary; previous: RevenueSummary }> {
  const [current, previous] = await Promise.all([stats.revenueSummary(siteId, range), stats.revenueSummary(siteId, previousRange(range, now))]);
  return { current, previous };
}

/** Everything the Revenue page shows, fetched in parallel where it can be. */
export async function loadRevenue(
  stats: RevenueStats,
  siteId: string,
  range: DateRange,
  { by, limit, row = null, now = new Date() }: { by: AttributionBy; limit: number; /** An attribution row's key, to drill into. */ row?: string | null; now?: Date },
): Promise<RevenueReport> {
  const [{ current: summary, previous }, purchases] = await Promise.all([
    loadRevenueComparison(stats, siteId, range, now),
    stats.purchases(siteId, range, limit + 1, 0),
  ]);
  const visitorIds = [...new Set(purchases.map((p) => p.visitorId))];
  const oldest = purchases.length ? Math.min(...purchases.map((p) => Date.parse(p.ts))) : 0;
  const newest = purchases.length ? Math.max(...purchases.map((p) => Date.parse(p.ts))) : 0;
  const currency = summary.currency;
  const [events, attribution, detail] = await Promise.all([
    visitorIds.length
      ? stats.eventsOfVisitors(siteId, visitorIds, new Date(oldest - LOOKBACK_DAYS * 86_400_000), new Date(newest + 1), MAX_BUYER_EVENTS)
      : Promise.resolve([]),
    currency ? stats.attribution(siteId, range, by, currency, 20) : Promise.resolve([]),
    currency && row !== null ? stats.attributionDetail(siteId, range, by, row, currency, DETAIL_ROWS) : Promise.resolve(null),
  ]);
  return { summary, previous, journeys: purchasingJourneys(purchases, events), attribution, detail };
}
