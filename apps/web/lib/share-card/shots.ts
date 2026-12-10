import type { DateRange } from "../range";
import { rangeLabel } from "../range-label";
import type { RealtimeSource } from "../realtime/types";
import { loadRevenueComparison } from "../revenue/load";
import type { RevenueStats } from "../revenue/types";
import type { EngagementStats, StatsSource } from "../stats/types";
import { loadShotInput } from "./load";
import { buildShot, type CardShot } from "./model";
import { isStatsCard, type ShareOptions } from "./options";
import { REALTIME_PAGES, realtimeShot } from "./realtime-shot";
import { REVENUE_SOURCES_READ, revenueShot } from "./revenue-shot";

/** Where the share images read their numbers. Each is opened only when a card needs it. */
export interface ShotSources {
  stats: () => StatsSource & EngagementStats & Pick<RevenueStats, "revenueSummary" | "attribution">;
  realtime: () => Pick<RealtimeSource, "snapshot">;
}

export interface ShotSite {
  id: string;
  name: string;
  domain: string;
  timezone: string;
}

/**
 * Reads what one card's share image shows and turns it into the picture's data. Dashboard cards read the period's
 * visits; realtime reads who is on the site now (the range does not apply); revenue reads what the period earned
 * and where its buyers first came from.
 */
export async function loadShot(sources: ShotSources, site: ShotSite, options: ShareOptions, range: DateRange, now: Date): Promise<CardShot> {
  const { card } = options;
  if (isStatsCard(card)) return buildShot(await loadShotInput(sources.stats(), site, { ...options, card }, range, now));
  switch (card) {
    case "realtime":
      return realtimeShot(await sources.realtime().snapshot(site.id, now, { pageLimit: REALTIME_PAGES, feedLimit: 0 }), site, options);
    case "revenue": {
      const stats = sources.stats();
      const { current, previous } = await loadRevenueComparison(stats, site.id, range, now);
      const sourcesRows = current.currency ? await stats.attribution(site.id, range, "source", current.currency, REVENUE_SOURCES_READ) : [];
      return revenueShot({ options, site, rangeLabel: rangeLabel(range), summary: current, previous, sources: sourcesRows });
    }
  }
}
