import { ALPHA3_TO_ALPHA2 } from "./countries.generated";
import type { SearchRow } from "./types";

/** The first day Google has AI Overviews and AI Mode numbers for. */
export const AI_DATA_SINCE = "2026-05-18";

export type SearchInterval = "day" | "week" | "month";

export interface SearchTotals {
  clicks: number;
  impressions: number;
  /** Clicks per impression, 0..1; null without impressions. */
  ctr: number | null;
  /** Average position weighted by impressions (1 = top); null without impressions or for AI answers. */
  position: number | null;
}

export interface SearchPoint {
  /** First day of the bucket, YYYY-MM-DD. */
  day: string;
  clicks: number;
  impressions: number;
}

export interface SearchRowView {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number | null;
  position: number | null;
}

/** One scope's figures: Google Search as a whole, or only its AI answers. */
export interface ScopeReport {
  totals: SearchTotals;
  previous: SearchTotals;
  series: SearchPoint[];
  previousSeries: SearchPoint[];
}

export interface SearchReport {
  days: { start: string; end: string };
  previousDays: { start: string; end: string };
  interval: SearchInterval;
  all: ScopeReport & {
    queries: SearchRowView[];
    pages: SearchRowView[];
    countries: SearchRowView[];
    devices: SearchRowView[];
  };
  /** Null when the whole period is before Google had AI numbers. */
  ai: (ScopeReport & { pages: SearchRowView[]; partial: boolean }) | null;
  /** The first day Google is still filling in, when the period reaches it. */
  incompleteFrom: string | null;
}

const ALPHA2 = new Map(ALPHA3_TO_ALPHA2.split(" ").map((e) => [e.slice(0, 3), e.slice(3)]));

/** "usa" -> "US". Unknown codes ("zzz") stay as they are, upper-cased, and read as unknown. */
export function countryCode(alpha3: string): string {
  return ALPHA2.get(alpha3.toLowerCase()) ?? alpha3.toUpperCase();
}

/** "MOBILE" -> "Mobile". */
export function deviceName(key: string): string {
  const k = key.toLowerCase();
  return k === "mobile" ? "Mobile" : k === "desktop" ? "Desktop" : k === "tablet" ? "Tablet" : key;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

/** Totals of rows grouped by one dimension; positions weighted by impressions, as Search Console averages them. */
export function totalsOf(rows: readonly SearchRow[]): SearchTotals {
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  let positioned = 0;
  for (const r of rows) {
    clicks += r.clicks;
    impressions += r.impressions;
    if (r.position !== undefined) {
      weighted += r.position * r.impressions;
      positioned += r.impressions;
    }
  }
  return { clicks, impressions, ctr: ratio(clicks, impressions), position: positioned > 0 ? weighted / positioned : null };
}

export function rowViews(rows: readonly SearchRow[], key: (k: string) => string = (k) => k): SearchRowView[] {
  const merged = new Map<string, SearchRow[]>();
  for (const r of rows) {
    const k = key(r.keys[0] ?? "");
    const list = merged.get(k);
    if (list) list.push(r);
    else merged.set(k, [r]);
  }
  return [...merged]
    .map(([k, rs]) => ({ key: k, ...totalsOf(rs) }))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions || a.key.localeCompare(b.key));
}

const DAY = 86_400_000;
const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDaysTo(day: string, n: number): string {
  return toDay(toMs(day) + n * DAY);
}

export function daysBetween(start: string, end: string): number {
  return Math.round((toMs(end) - toMs(start)) / DAY) + 1;
}

/** Days up to about three months, weeks (from Monday) up to about a year, months beyond: at most about 100 points. */
export function intervalFor(days: number): SearchInterval {
  return days <= 93 ? "day" : days <= 371 ? "week" : "month";
}

function bucketOf(day: string, interval: SearchInterval): string {
  if (interval === "day") return day;
  if (interval === "month") return `${day.slice(0, 7)}-01`;
  const ms = toMs(day);
  const weekday = (new Date(ms).getUTCDay() + 6) % 7;
  return toDay(ms - weekday * DAY);
}

/**
 * Rows grouped by date, as a gapless series from `start` to the last day Google answered for (or `end`, when it
 * answered for none). Days Google left out had no impressions; days after its last answer are not there yet.
 */
export function seriesOf(rows: readonly SearchRow[], start: string, end: string, interval: SearchInterval, lastDay: string | null): SearchPoint[] {
  const byDay = new Map(rows.map((r) => [r.keys[0] ?? "", r]));
  const stop = lastDay && lastDay < end ? lastDay : end;
  const points = new Map<string, SearchPoint>();
  for (let d = start; d <= stop; d = addDaysTo(d, 1)) {
    const b = bucketOf(d, interval);
    const p = points.get(b) ?? { day: b, clicks: 0, impressions: 0 };
    const r = byDay.get(d);
    if (r) {
      p.clicks += r.clicks;
      p.impressions += r.impressions;
    }
    points.set(b, p);
  }
  return [...points.values()];
}

/** The latest day any of these date-grouped results has a row for. */
export function lastDayOf(...results: readonly (readonly SearchRow[])[]): string | null {
  let last: string | null = null;
  for (const rows of results) for (const r of rows) if (r.keys[0] && (!last || r.keys[0] > last)) last = r.keys[0];
  return last;
}

export interface ReportInput {
  days: { start: string; end: string };
  previousDays: { start: string; end: string };
  byDate: SearchRow[];
  previousByDate: SearchRow[];
  queries: SearchRow[];
  pages: SearchRow[];
  countries: SearchRow[];
  devices: SearchRow[];
  /** Null when the period is wholly before AI_DATA_SINCE (nothing was asked). */
  ai: { byDate: SearchRow[]; previousByDate: SearchRow[]; pages: SearchRow[] } | null;
  incompleteFrom: string | null;
}

export function buildSearchReport(input: ReportInput): SearchReport {
  const { days, previousDays } = input;
  const interval = intervalFor(daysBetween(days.start, days.end));
  // Google is still behind on the newest days: the line stops at the latest day it has anything for (a day it is
  // filling in counts, even with no rows yet). The previous period is long done, so it runs to its end.
  const answered = lastDayOf(input.byDate, input.ai?.byDate ?? []);
  const last = answered && input.incompleteFrom ? (answered > input.incompleteFrom ? answered : input.incompleteFrom) : (answered ?? input.incompleteFrom);
  const scope = (byDate: SearchRow[], previousByDate: SearchRow[]): ScopeReport => ({
    totals: totalsOf(byDate),
    previous: totalsOf(previousByDate),
    series: seriesOf(byDate, days.start, days.end, interval, last),
    previousSeries: seriesOf(previousByDate, previousDays.start, previousDays.end, interval, null),
  });
  const ai = input.ai;
  return {
    days,
    previousDays,
    interval,
    all: {
      ...scope(input.byDate, input.previousByDate),
      queries: rowViews(input.queries),
      pages: rowViews(input.pages),
      countries: rowViews(input.countries, countryCode),
      devices: rowViews(input.devices, deviceName),
    },
    ai: ai
      ? {
          ...scope(ai.byDate, ai.previousByDate),
          // AI answers carry no position.
          pages: rowViews(ai.pages).map((r) => ({ ...r, position: null })),
          partial: days.start < AI_DATA_SINCE,
        }
      : null,
    incompleteFrom: input.incompleteFrom && input.incompleteFrom <= days.end ? input.incompleteFrom : null,
  };
}

/** The share of all Google impressions that were inside AI answers, 0..1; null without impressions. */
export function aiShare(report: SearchReport): number | null {
  return report.ai ? ratio(report.ai.totals.impressions, report.all.totals.impressions) : null;
}
