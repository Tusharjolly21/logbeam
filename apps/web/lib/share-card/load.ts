import { previousRange, type DateRange } from "../range";
import { rangeLabel } from "../range-label";
import type { EngagementStats, StatsSource } from "../stats/types";
import type { StatsShareOptions } from "./options";
import type { ShotInput } from "./model";

/** Rows read for a breakdown: enough to count the countries or sources of nearly any site, while staying one query. */
export const READ_LIMIT = 500;

/**
 * Reads what a card's share image needs, for the whole site over the page's range (filters are not applied: the
 * image speaks for the site). The overview chart reads its four numbers and series; a breakdown reads its tab.
 */
export async function loadShotInput(
  stats: StatsSource & EngagementStats,
  site: { id: string; name: string; domain: string; timezone: string },
  options: StatsShareOptions,
  range: DateRange,
  now: Date,
): Promise<ShotInput> {
  const base = { options, site: { name: site.name, domain: site.domain, timezone: site.timezone }, rangeLabel: rangeLabel(range) };
  const before = previousRange(range, now);
  if (options.card === "overview") {
    const [summary, previous, engagement, series] = await Promise.all([
      stats.summary(site.id, range),
      stats.summary(site.id, before),
      stats.engagement(site.id, range),
      stats.series(site.id, range, now),
    ]);
    return { ...base, summary, previous, engagement, series, rows: [] };
  }
  const [summary, previous, rows] = await Promise.all([
    stats.summary(site.id, range),
    stats.summary(site.id, before),
    stats.breakdown(site.id, range, options.dimension!, READ_LIMIT),
  ]);
  return { ...base, summary, previous, rows, rowsCapped: rows.length >= READ_LIMIT };
}
