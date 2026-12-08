import { percentChange } from "../format";
import { previousRange, type DateRange } from "../range";
import type { Dimension } from "../stats/dimensions";
import type { EventRow, EventStats, GoalStats, StatsSource } from "../stats/types";
import type { Goal } from "./types";

/** A breakdown row of converting visitors, with the share of that row's visitors who converted. */
export interface GoalDetailRow extends EventRow {
  /** Converting visitors / all visitors with this value, 0..1. Null when the value has no visitors on record. */
  rate: number | null;
}

export interface GoalPoint {
  t: string;
  visitors: number;
  conversions: number;
}

export interface GoalPageReport {
  goal: Goal;
  visitors: number;
  conversions: number;
  /** Visitors (daily unique) in the range, the rate's denominator. */
  totalVisitors: number;
  rate: number | null;
  /** Percent change against the previous period of the same length; null when there is nothing to compare. */
  change: { visitors: number | null; conversions: number | null; rate: number | null };
  series: GoalPoint[];
  sources: GoalDetailRow[];
  pages: EventRow[];
  countries: GoalDetailRow[];
  devices: GoalDetailRow[];
  /** Event goals only: the event's property keys, the one shown, and its values among conversions. */
  properties: { keys: string[]; selected: string | null; rows: EventRow[] } | null;
}

/** Rows a breakdown on the goal page shows; the totals behind the rates are fetched wider so rows rarely miss theirs. */
export const GOAL_DETAIL_LIMIT = 10;
const TOTALS_LIMIT = 1000;
const PROPERTY_KEYS_LIMIT = 20;

/** Share of `total` that converted, capped at 100% (event-only visitors are not in the page view totals). */
export function conversionRate(converted: number, total: number | undefined): number | null {
  if (!total) return null;
  return Math.min(1, converted / total);
}

/** Rate change in percent of the old rate, like the other tiles; null when either side is unknown. */
function rateChange(now: number | null, before: number | null): number | null {
  return now === null || before === null ? null : percentChange(now, before);
}

function withRates(rows: readonly EventRow[], totals: readonly { key: string; visitors: number }[]): GoalDetailRow[] {
  const byKey = new Map(totals.map((r) => [r.key, r.visitors]));
  return rows.map((r) => ({ ...r, rate: conversionRate(r.visitors, byKey.get(r.key)) }));
}

/**
 * Everything the goal page shows: totals against the previous period, conversions and rate over time,
 * and where converting visitors came from with each row's own conversion rate. Sources compare
 * converting visits with all visits from that source (the Sources breakdown); countries and devices
 * compare converting visitors with all visitors there.
 */
export async function loadGoalPage(
  stats: StatsSource & GoalStats & EventStats,
  goal: Goal,
  siteId: string,
  range: DateRange,
  { now = new Date(), property }: { now?: Date; property?: string } = {},
): Promise<GoalPageReport> {
  const before = previousRange(range, now);
  const totalsOf = (d: Dimension) => stats.breakdown(siteId, range, d, TOTALS_LIMIT);
  const [detail, summary, [prev], prevSummary, sourceTotals, countryTotals, deviceTotals, keys] = await Promise.all([
    stats.goalDetail(siteId, range, goal, GOAL_DETAIL_LIMIT, now),
    stats.summary(siteId, range),
    stats.goalConversions(siteId, before, [goal]),
    stats.summary(siteId, before),
    totalsOf("source"),
    totalsOf("country"),
    totalsOf("device"),
    goal.kind === "event" ? stats.eventPropertyKeys(siteId, range, goal.match, PROPERTY_KEYS_LIMIT) : Promise.resolve(null),
  ]);
  const rate = conversionRate(detail.visitors, summary.visitors);
  const prevRate = conversionRate(prev?.visitors ?? 0, prevSummary.visitors);
  const selected = keys ? (property && keys.includes(property) ? property : (keys[0] ?? null)) : null;
  const propertyRows = selected ? await stats.eventProperty(siteId, range, goal.match, selected, GOAL_DETAIL_LIMIT) : [];
  return {
    goal,
    visitors: detail.visitors,
    conversions: detail.conversions,
    totalVisitors: summary.visitors,
    rate,
    change: {
      visitors: percentChange(detail.visitors, prev?.visitors ?? 0),
      conversions: percentChange(detail.conversions, prev?.conversions ?? 0),
      rate: rateChange(rate, prevRate),
    },
    series: detail.series,
    sources: withRates(detail.sources, sourceTotals),
    pages: detail.pages,
    countries: withRates(detail.countries, countryTotals),
    devices: withRates(detail.devices, deviceTotals),
    properties: keys ? { keys, selected, rows: propertyRows } : null,
  };
}
