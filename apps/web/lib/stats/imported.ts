import { localDate, formatLocalDate } from "../timezone";
import { wholeDays, type DateRange } from "../range";
import type { Dimension } from "./dimensions";
import type { Engagement } from "./sessions";
import type { AnalyticsStore, EventRow, Point, Row, Summary } from "./types";
import type { Filter } from "./filters";

/**
 * Daily totals imported from tools that export aggregates instead of raw events (Plausible), stored in
 * ClickHouse imported_daily (db/clickhouse/004_imported_daily.sql) by services/importd.
 *
 * They have no visitors or times of day, only per-day numbers per value, so they count toward:
 * - reports without filters (a filter needs the visit behind each number),
 * - local days a range covers whole (see wholeDays), and day buckets of the chart,
 * - the dimensions the export has (no hostname).
 * Goals, funnels, sessions and visitor lists use collected events only.
 */
export const IMPORTED_DIMENSIONS = ["page", "entry_page", "exit_page", "source", "ai_source", "utm_source", "utm_medium", "utm_campaign", "country", "device", "browser", "os"] as const satisfies readonly Dimension[];
export type ImportedDimension = (typeof IMPORTED_DIMENSIONS)[number];

const isImportedDimension = (d: Dimension): d is ImportedDimension => (IMPORTED_DIMENSIONS as readonly string[]).includes(d);

/** Inclusive local days, "YYYY-MM-DD". */
export interface DaySpan {
  first: string;
  last: string;
}

export interface ImportedTotals {
  visitors: number;
  pageviews: number;
  visits: number;
  bounces: number;
  /** Seconds, summed over the visits. */
  visitDuration: number;
}

export const NO_IMPORTED_TOTALS: ImportedTotals = { visitors: 0, pageviews: 0, visits: 0, bounces: 0, visitDuration: 0 };

/** Read side of imported_daily. ClickHouse in production, memory in tests. */
export interface ImportedSource {
  totals(siteId: string, days: DaySpan): Promise<ImportedTotals>;
  /** Page views and visitors per day that has any, in day order. */
  daily(siteId: string, days: DaySpan): Promise<{ date: string; pageviews: number; visitors: number }[]>;
  /** Top values, ranked like StatsSource.breakdown. ai_source keeps the AI assistants among the sources. */
  breakdown(siteId: string, days: DaySpan, dimension: ImportedDimension, limit: number): Promise<Row[]>;
  /** Custom events by name, ranked like EventStats.eventNames. */
  events(siteId: string, days: DaySpan, limit: number): Promise<EventRow[]>;
}

/**
 * Both sides are cut to a top list before they are merged, so a value ranked low on each side but high in
 * the sum could be missed. Fetching more than shown makes that rare; the totals are exact either way.
 */
const MERGE_HEADROOM = 3;
const fetchLimit = (limit: number) => Math.min(Math.max(limit * MERGE_HEADROOM, limit + 20), 1000);

export function mergeRows(a: readonly Row[], b: readonly Row[], limit: number): Row[] {
  const sum = new Map<string, Row>();
  for (const r of [...a, ...b]) {
    const s = sum.get(r.key);
    if (s) {
      s.pageviews += r.pageviews;
      s.visitors += r.visitors;
    } else sum.set(r.key, { ...r });
  }
  return [...sum.values()].sort((x, y) => y.visitors - x.visitors || y.pageviews - x.pageviews || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0)).slice(0, limit);
}

export function mergeEventRows(a: readonly EventRow[], b: readonly EventRow[], limit: number): EventRow[] {
  const sum = new Map<string, EventRow>();
  for (const r of [...a, ...b]) {
    const s = sum.get(r.key);
    if (s) {
      s.events += r.events;
      s.visitors += r.visitors;
    } else sum.set(r.key, { ...r });
  }
  return [...sum.values()].sort((x, y) => y.visitors - x.visitors || y.events - x.events || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0)).slice(0, limit);
}

export function addEngagement(e: Engagement, t: ImportedTotals): Engagement {
  if (t.visits === 0) return e;
  // Imported tools report a mean, not a median: it stands in only when LogBeam has no visits of its own.
  // Bounced visits last 0 seconds, so the mean is taken over the visits that did not bounce.
  const timed = t.visits - t.bounces;
  const fallback = timed > 0 ? Math.floor(t.visitDuration / timed) : null;
  return { sessions: e.sessions + t.visits, bounces: e.bounces + t.bounces, medianDurationSeconds: e.medianDurationSeconds ?? fallback };
}

export function addSeries(points: readonly Point[], daily: readonly { date: string; pageviews: number; visitors: number }[], timeZone: string): Point[] {
  // Each imported day goes to the point whose bucket holds it: the last one starting on or before that day, so a
  // week or month point sums its days. Points are in order and "YYYY-MM-DD" keys sort as text.
  const starts = points.map((p) => formatLocalDate(localDate(new Date(p.t), timeZone)));
  const out = points.map((p) => ({ ...p }));
  for (const d of daily) {
    let i = starts.length - 1;
    while (i >= 0 && starts[i]! > d.date) i--;
    if (i < 0) continue;
    out[i]!.pageviews += d.pageviews;
    out[i]!.visitors += d.visitors;
  }
  return out;
}

type Overridden = Pick<AnalyticsStore, "summary" | "series" | "breakdown" | "engagement" | "eventNames">;

/**
 * Adds imported daily totals to the reports they can answer, and passes every other call through.
 * Calls with filters, ranges without a whole day, and hour charts are answered from collected events only. Day, week
 * and month charts add each imported day to the point that holds it.
 */
export function withImported<T extends AnalyticsStore>(store: T, imported: ImportedSource): T {
  const days = (range: DateRange, filters: readonly Filter[] = []) => (filters.length > 0 ? null : wholeDays(range));
  const overrides: Overridden = {
    async summary(siteId, range, filters): Promise<Summary> {
      const span = days(range, filters);
      if (!span) return store.summary(siteId, range, filters);
      const [own, t] = await Promise.all([store.summary(siteId, range, filters), imported.totals(siteId, span)]);
      return { pageviews: own.pageviews + t.pageviews, visitors: own.visitors + t.visitors };
    },
    async series(siteId, range, now, filters) {
      const span = days(range, filters);
      if (!span || range.interval === "hour") return store.series(siteId, range, now, filters);
      const [own, daily] = await Promise.all([store.series(siteId, range, now, filters), imported.daily(siteId, span)]);
      return addSeries(own, daily, range.timeZone);
    },
    async breakdown(siteId, range, dimension, limit, filters) {
      const span = days(range, filters);
      if (!span || !isImportedDimension(dimension)) return store.breakdown(siteId, range, dimension, limit, filters);
      const n = fetchLimit(limit);
      const [own, more] = await Promise.all([store.breakdown(siteId, range, dimension, n, filters), imported.breakdown(siteId, span, dimension, n)]);
      return mergeRows(own, more, limit);
    },
    async engagement(siteId, range, filters) {
      const span = days(range, filters);
      if (!span) return store.engagement(siteId, range, filters);
      const [own, t] = await Promise.all([store.engagement(siteId, range, filters), imported.totals(siteId, span)]);
      return addEngagement(own, t);
    },
    async eventNames(siteId, range, limit) {
      const span = days(range);
      if (!span) return store.eventNames(siteId, range, limit);
      const n = fetchLimit(limit);
      const [own, more] = await Promise.all([store.eventNames(siteId, range, n), imported.events(siteId, span, n)]);
      return mergeEventRows(own, more, limit);
    },
  };
  return new Proxy(store, {
    get(target, prop, receiver) {
      if (Object.hasOwn(overrides, prop)) return overrides[prop as keyof Overridden];
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
