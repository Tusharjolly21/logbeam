import type { AccountView } from "./accounts";
import type { DayTraffic, SiteTraffic } from "./traffic";
import type { SiteRecord } from "./types";

const DAY = 86_400_000;

/** The usage page reads this many days of traffic, and the same again before it to compare with. */
export const USAGE_DAYS = 30;

/** A workspace this far into its plan (on pace for the month) counts as near its limit. */
export const NEAR_LIMIT = 0.8;

const startOfUtcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** The days the page reads: `days` whole UTC days ending with today, and the same number before them. */
export function usageWindow(now: Date, days = USAGE_DAYS): { from: Date; split: Date; to: Date } {
  const to = startOfUtcDay(now) + DAY;
  return { from: new Date(to - 2 * days * DAY), split: new Date(to - days * DAY), to: new Date(to) };
}

/** How far through its UTC calendar month `now` is, from just above 0 to 1. Billing counts by this month. */
export function monthElapsed(now: Date): number {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  return Math.min(1, Math.max(now.getTime() - start, 1) / (end - start));
}

/**
 * Where a month's count will land at the pace so far. In the first day of a month the pace says little, so the
 * count itself is returned until a full day has passed.
 */
export function onPace(soFar: number, now: Date): number {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  if (now.getTime() - start < DAY) return soFar;
  return Math.round(soFar / monthElapsed(now));
}

/** One count per UTC day for the last `days` days, today last; days with nothing are 0. Shaped for DailyBars. */
export function dailySeries(rows: readonly DayTraffic[], days: number, now: Date): { t: string; count: number }[] {
  const by = new Map(rows.map((r) => [r.day, r.events]));
  const first = startOfUtcDay(now) - (days - 1) * DAY;
  return Array.from({ length: days }, (_, i) => {
    const t = new Date(first + i * DAY).toISOString();
    return { t, count: by.get(t.slice(0, 10)) ?? 0 };
  });
}

/** Events in [from, to) from a per-day list. */
export function eventsBetween(rows: readonly DayTraffic[], from: Date, to: Date): number {
  const a = from.toISOString().slice(0, 10);
  const b = to.toISOString().slice(0, 10);
  return rows.reduce((n, r) => (r.day >= a && r.day < b ? n + r.events : n), 0);
}

export interface BusySite {
  site: SiteRecord;
  events: number;
  visitors: number;
  lastEventAt: Date | null;
  /** Share of the busiest site's events, 0 to 100, for the bar behind the row. */
  barPercent: number;
}

/** Sites by events, busiest first. Traffic for a site that no longer exists is left out. */
export function busiestSites(traffic: readonly SiteTraffic[], sites: readonly SiteRecord[], limit: number): BusySite[] {
  const byId = new Map(sites.map((s) => [s.id, s]));
  const rows = traffic
    .flatMap((t) => {
      const site = byId.get(t.siteId);
      return site && t.events > 0 ? [{ site, events: t.events, visitors: t.visitors, lastEventAt: t.lastEventAt }] : [];
    })
    .sort((a, b) => b.events - a.events || a.site.domain.localeCompare(b.site.domain))
    .slice(0, limit);
  const top = rows[0]?.events ?? 0;
  return rows.map((r) => ({ ...r, barPercent: top ? (r.events / top) * 100 : 0 }));
}

/** Sites with nothing counted in the window, newest first: people who added a site and have not set it up yet. */
export function sitesWithoutData(traffic: readonly SiteTraffic[], sites: readonly SiteRecord[]): SiteRecord[] {
  const counting = new Set(traffic.filter((t) => t.events > 0).map((t) => t.siteId));
  return sites.filter((s) => !counting.has(s.id)).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/** Sites whose last counted event is within a day of `now`. */
export function sitesCountingToday(traffic: readonly SiteTraffic[], now: Date): number {
  return traffic.filter((t) => t.lastEventAt && now.getTime() - t.lastEventAt.getTime() < DAY).length;
}

export interface PlanUse {
  account: AccountView;
  used: number;
  limit: number;
  /** Used so far this month, as a share of the plan (1 = all of it). */
  share: number;
  /** Where the month will land at this pace, as a share of the plan. */
  paceShare: number;
}

/**
 * Each workspace with a plan, through its owner's row (so a workspace with several members shows once), fullest
 * first by where the month is heading.
 */
export function planUse(accounts: readonly AccountView[], now: Date): PlanUse[] {
  return accounts
    .flatMap((a) => {
      if (a.role !== "owner" || !a.eventsLimit) return [];
      const used = a.eventsThisMonth ?? 0;
      return [{ account: a, used, limit: a.eventsLimit, share: used / a.eventsLimit, paceShare: onPace(used, now) / a.eventsLimit }];
    })
    .sort((a, b) => b.paceShare - a.paceShare || b.used - a.used);
}

export interface UsageSummary {
  events: number;
  /** Change against the days before, in percent; null with nothing before to compare. */
  eventsChange: number | null;
  /** Visitors added up site by site: one person on two sites counts twice. */
  visitors: number;
  monthSoFar: number;
  monthOnPace: number;
  sites: number;
  sitesThisWeek: number;
  countingToday: number;
  waiting: number;
  nearLimit: number;
  overLimit: number;
}

export function usageSummary(input: {
  days: readonly DayTraffic[];
  traffic: readonly SiteTraffic[];
  sites: readonly SiteRecord[];
  plans: readonly PlanUse[];
  now: Date;
}): UsageSummary {
  const { days, traffic, sites, plans, now } = input;
  const w = usageWindow(now);
  const events = eventsBetween(days, w.split, w.to);
  const before = eventsBetween(days, w.from, w.split);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthSoFar = eventsBetween(days, monthStart, w.to);
  const known = new Set(sites.map((s) => s.id));
  const live = traffic.filter((t) => known.has(t.siteId));
  return {
    events,
    eventsChange: before ? Math.round(((events - before) / before) * 100) : null,
    visitors: live.reduce((n, t) => n + t.visitors, 0),
    monthSoFar,
    monthOnPace: onPace(monthSoFar, now),
    sites: sites.length,
    sitesThisWeek: sites.filter((s) => now.getTime() - s.createdAt.getTime() < 7 * DAY).length,
    countingToday: sitesCountingToday(live, now),
    waiting: sitesWithoutData(live, sites).length,
    nearLimit: plans.filter((p) => p.paceShare >= NEAR_LIMIT && p.share < 1).length,
    overLimit: plans.filter((p) => p.share >= 1).length,
  };
}
