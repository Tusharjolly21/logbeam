import type { DateRange } from "../range";
import { rangeLabel } from "../range-label";
import { parseRetentionWeeks, retentionView } from "../dashboard/retention";
import { loadFunnelReport } from "../funnels/report";
import type { FunnelStore } from "../funnels/types";
import { loadGoalsReport } from "../goals/report";
import type { GoalStore } from "../goals/types";
import type { RealtimeSource } from "../realtime/types";
import { loadRevenueComparison } from "../revenue/load";
import type { RevenueStats } from "../revenue/types";
import type { ReturningStats } from "../stats/returning";
import type { EngagementStats, FunnelStats, GoalStats, StatsSource } from "../stats/types";
import { funnelShot } from "./funnel-shot";
import { goalsShot } from "./goals-shot";
import { loadShotInput } from "./load";
import { buildShot, type CardShot } from "./model";
import { isStatsCard, type ShareOptions } from "./options";
import { REALTIME_PAGES, realtimeShot } from "./realtime-shot";
import { returningShot } from "./returning-shot";
import { REVENUE_SOURCES_READ, revenueShot } from "./revenue-shot";

/** Where the share images read their numbers. Each is opened only when a card needs it. */
export interface ShotSources {
  stats: () => StatsSource & EngagementStats & GoalStats & FunnelStats & Pick<ReturningStats, "weeklyRetention"> & Pick<RevenueStats, "revenueSummary" | "attribution">;
  realtime: () => Pick<RealtimeSource, "snapshot">;
  goals: () => Pick<GoalStore, "list">;
  funnels: () => Pick<FunnelStore, "list">;
}

/** The card asked for names something the site does not have, such as a deleted funnel. */
export class ShotNotFound extends Error {}

export interface ShotSite {
  id: string;
  name: string;
  domain: string;
  timezone: string;
}

/**
 * Reads what one card's share image shows and turns it into the picture's data. Dashboard cards read the period's
 * visits; realtime reads who is on the site now (the range does not apply); revenue reads what the period earned
 * and where its buyers first came from; goals and funnels read the site's own definitions, then their numbers;
 * returning reads the weekly grid (its subject is the number of weeks, the range does not apply).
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
    case "goals": {
      const stats = sources.stats();
      const report = await loadGoalsReport(stats, await sources.goals().list(site.id), site.id, range);
      return goalsShot({ options, site, rangeLabel: rangeLabel(range), report });
    }
    case "funnels": {
      // Only this site's funnels are looked in, so an id from another site is simply not found.
      const all = await sources.funnels().list(site.id);
      const funnel = options.subject ? all.find((f) => f.id === options.subject) : all[0];
      if (!funnel) throw new ShotNotFound("funnel");
      return funnelShot({ options, site, rangeLabel: rangeLabel(range), report: await loadFunnelReport(sources.stats(), funnel, site.id, range) });
    }
    case "returning": {
      const weeks = parseRetentionWeeks(options.subject ?? undefined);
      const view = retentionView(await sources.stats().weeklyRetention(site.id, weeks, now, site.timezone));
      return returningShot({ options, site, weeks, view });
    }
  }
}
