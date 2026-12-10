import type { DateRange } from "../range";
import { LOOKBACK_DAYS } from "../journeys/load";
import { purchasingJourneys } from "./journeys";
import type { RevenueStats } from "./types";

/** Most purchases drawn on the overview chart. Past this the bars cover only the newest ones (and say so). */
export const MAX_CHART_PURCHASES = 1000;
/** Bounds the read of buyers' earlier page views, which only name where each buyer came from. */
const MAX_BUYER_EVENTS = 20_000;

/** One purchase on the chart: when, how much, who, and the referrer of the buyer's first visit. */
export interface ChartPurchase {
  ts: string;
  amountCents: number;
  /** User id when sent, else the visitor id: seeds the buyer's avatar. */
  customer: string;
  /** The buyer's first referrer in the look-back, "" for direct or unknown. */
  cameFrom: string;
}

/** The purchases of one chart bucket and their total. */
export interface RevenueBucket {
  cents: number;
  /** Biggest first. */
  purchases: ChartPurchase[];
}

/** What the overview chart draws as revenue bars and purchase marks, bucket by bucket. */
export interface ChartRevenue {
  currency: string;
  buckets: RevenueBucket[];
  /** True when there were more purchases than MAX_CHART_PURCHASES, so the oldest are left out. */
  partial: boolean;
}

/**
 * The period's purchases in `currency` with where each buyer first came from. Free purchases are
 * left out: they would draw marks without bars.
 */
export async function loadChartPurchases(
  stats: Pick<RevenueStats, "purchases" | "eventsOfVisitors">,
  siteId: string,
  range: DateRange,
  currency: string,
): Promise<{ purchases: ChartPurchase[]; partial: boolean }> {
  const rows = await stats.purchases(siteId, range, MAX_CHART_PURCHASES + 1, 0);
  const partial = rows.length > MAX_CHART_PURCHASES;
  const paid = rows.slice(0, MAX_CHART_PURCHASES).filter((p) => p.currency === currency && p.amountCents > 0);
  if (paid.length === 0) return { purchases: [], partial };
  const times = paid.map((p) => Date.parse(p.ts));
  const events = await stats.eventsOfVisitors(
    siteId,
    [...new Set(paid.map((p) => p.visitorId))],
    new Date(Math.min(...times) - LOOKBACK_DAYS * 86_400_000),
    new Date(Math.max(...times) + 1),
    MAX_BUYER_EVENTS,
  );
  const purchases = purchasingJourneys(paid, events).map((j) => ({ ts: j.purchase.ts, amountCents: j.purchase.amountCents, customer: j.purchase.customer, cameFrom: j.cameFrom }));
  return { purchases, partial };
}

/**
 * Sorts purchases into the chart's buckets: each goes to the last bucket that starts at or before
 * it. `starts` are the buckets' start times (the series' `t`), oldest first.
 */
export function revenueBuckets(starts: readonly string[], purchases: readonly ChartPurchase[]): RevenueBucket[] {
  const at = starts.map((t) => Date.parse(t));
  const buckets: RevenueBucket[] = at.map(() => ({ cents: 0, purchases: [] }));
  for (const p of purchases) {
    const t = Date.parse(p.ts);
    let lo = 0;
    let hi = at.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (at[mid]! <= t) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    if (found < 0) continue;
    const b = buckets[found]!;
    b.cents += p.amountCents;
    b.purchases.push(p);
  }
  for (const b of buckets) b.purchases.sort((a, c) => c.amountCents - a.amountCents || a.ts.localeCompare(c.ts));
  return buckets;
}

/** Revenue bars for a series, or null when there is nothing to draw. */
export function chartRevenue(starts: readonly string[], currency: string, loaded: { purchases: ChartPurchase[]; partial: boolean }): ChartRevenue | null {
  if (!currency || loaded.purchases.length === 0) return null;
  return { currency, buckets: revenueBuckets(starts, loaded.purchases), partial: loaded.partial };
}
