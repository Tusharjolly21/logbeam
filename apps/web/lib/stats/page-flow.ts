/**
 * One page's report beyond its page views: how visits moved through it, how far it was read, and what the
 * people who saw it went on to do. Sessions are the Journeys ones (paths.ts, sessions.ts): one visitor's
 * events on one day in the site's time zone, split at 30 minute gaps, page views in time order (then event id).
 *
 * The functions here are the reference the ClickHouse queries (clickhouse.ts) are checked against.
 */
import type { DateRange } from "../range";
import type { GoalMatcher } from "../goals/types";
import type { ScrollRow } from "./scroll";

/**
 * Key of the "outside" row: in `previous`, the session started on the page (people landed on it);
 * in `next`, the session ended there (people left). Real paths always start with "/".
 */
export const OUTSIDE = "";

/** Most rows a previous or next pages list may ask for, so a URL can't ask for an unbounded query. */
export const MAX_FLOW_ROWS = 100;

export interface FlowRow {
  /** The page before (or after) the one in the report, or OUTSIDE. */
  key: string;
  /** Times the report's page was reached from it (or left for it). */
  count: number;
}

export interface PageFlow {
  /**
   * Times the page shows up in a session's path, with repeats in a row collapsed (a reload is one).
   * Every `previous` and `next` row is counted out of this.
   */
  total: number;
  /** Of those, how many started a session (people landed on the page)... */
  entries: number;
  /** ...and how many ended one (people left the site from it). */
  exits: number;
  /** The page just before, ranked by count, then path. */
  previous: FlowRow[];
  /** The page just after, ranked the same way. */
  next: FlowRow[];
  /**
   * Time on page: for each view of it followed by another page view in the same session, the whole seconds until
   * that next page view. `timed` counts those views; the last view of a session can't be timed (nothing says
   * when people left), so a page people mostly leave from has few. Median, like visit duration; null without any.
   */
  timeOnPage: { timed: number; medianSeconds: number | null };
}

export const NO_FLOW: PageFlow = { total: 0, entries: 0, exits: 0, previous: [], next: [], timeOnPage: { timed: 0, medianSeconds: null } };

/** Visits that saw the page, and how many of them reached each goal afterwards. */
export interface PageGoals {
  /** Visits (visitor-days) with a view of the page: the same number as the page's visitors. */
  visits: number;
  /**
   * One number per goal, in the order asked: the visits that reached it at or after their first view of the
   * page that day. A page goal that matches the page itself is reached by every one of them.
   */
  reached: number[];
}

/** Purchases made by people who had seen the page. */
export interface PagePurchases {
  /** Purchase events (refunds aside), free ones included. */
  purchases: number;
  /** Distinct customers with a purchase above zero (user id when sent, else visitor id). */
  buyers: number;
  /** The purchases' amounts added up, before refunds, in minor units. */
  revenueCents: number;
}

export const NO_PURCHASES: PagePurchases = { purchases: 0, buyers: 0, revenueCents: 0 };

export interface PageStats {
  /** How sessions reached the page, where they went next, and time on page. Lists hold at most `limit` rows. */
  pageFlow(siteId: string, range: DateRange, path: string, limit: number): Promise<PageFlow>;
  /** Scroll depth of the page's views measured by the scroll add-on (see scroll.ts). */
  pageScroll(siteId: string, range: DateRange, path: string): Promise<Omit<ScrollRow, "key">>;
  /** Visits that saw the page and, per goal, how many reached it afterwards that day. */
  pageGoals(siteId: string, range: DateRange, path: string, goals: readonly GoalMatcher[]): Promise<PageGoals>;
  /**
   * The range's purchases in `currency` whose visitor viewed the page at or before buying, counting views from
   * ATTRIBUTION_LOOKBACK_DAYS before the range on (the window revenue attribution uses).
   */
  pagePurchases(siteId: string, range: DateRange, path: string, currency: string): Promise<PagePurchases>;
}

/** One page view of a session: when (epoch ms) and where. */
export interface FlowView {
  t: number;
  path: string;
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function ranked(counts: Map<string, number>, limit: number): FlowRow[] {
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || compare(a.key, b.key))
    .slice(0, limit);
}

/** The lower median (the ClickHouse quantileExactLow), null for none. */
export function lowerMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)]!;
}

/** `path`'s flow over sessions, each given as its page views in time order. */
export function pageFlow(sessions: readonly (readonly FlowView[])[], path: string, limit: number): PageFlow {
  const previous = new Map<string, number>();
  const next = new Map<string, number>();
  const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  const times: number[] = [];
  let total = 0;
  let entries = 0;
  let exits = 0;
  for (const views of sessions) {
    views.forEach((v, i) => {
      if (v.path === path && i + 1 < views.length) times.push(Math.floor((views[i + 1]!.t - v.t) / 1000));
    });
    const seq = views.map((v) => v.path).filter((p, i, all) => i === 0 || p !== all[i - 1]);
    seq.forEach((p, i) => {
      if (p !== path) return;
      total += 1;
      const before = i === 0 ? OUTSIDE : seq[i - 1]!;
      const after = i === seq.length - 1 ? OUTSIDE : seq[i + 1]!;
      if (before === OUTSIDE) entries += 1;
      if (after === OUTSIDE) exits += 1;
      add(previous, before);
      add(next, after);
    });
  }
  return { total, entries, exits, previous: ranked(previous, limit), next: ranked(next, limit), timeOnPage: { timed: times.length, medianSeconds: lowerMedian(times) } };
}
