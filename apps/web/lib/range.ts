/**
 * Date ranges for the dashboard. All days are UTC days for now; a per-site time zone
 * comes later with the sites table.
 */

export type Preset = "today" | "yesterday" | "7d" | "30d" | "90d" | "12m" | "24m" | "custom";
export type Interval = "hour" | "day";

export interface DateRange {
  preset: Preset;
  /** Inclusive start. */
  start: Date;
  /** Exclusive end. */
  end: Date;
  interval: Interval;
}

export const PRESETS: { value: Exclude<Preset, "custom">; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "12m", label: "Last 12 months" },
  { value: "24m", label: "Last 24 months" },
];

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** Longest custom range we allow (24 months plus a leap day), to keep queries bounded. */
export const MAX_RANGE_DAYS = 731;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** "2026-12-04" -> Date at 00:00 UTC, or null if not a real date. */
export function parseDay(s: string | undefined): Date | null {
  if (!s || !DATE_RE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || formatDay(d) !== s ? null : d;
}

export function formatDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function intervalFor(start: Date, end: Date): Interval {
  return end.getTime() - start.getTime() <= 2 * DAY ? "hour" : "day";
}

/**
 * Builds a range from URL search params: ?range=7d, or ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 * (both days inclusive). Anything invalid falls back to the last 7 days.
 */
export function resolveRange(params: { range?: string; from?: string; to?: string }, now: Date = new Date()): DateRange {
  const today = startOfUtcDay(now);
  const tomorrow = new Date(today.getTime() + DAY);
  const make = (preset: Preset, start: Date, end: Date): DateRange => ({ preset, start, end, interval: intervalFor(start, end) });

  switch (params.range) {
    case "today":
      return make("today", today, tomorrow);
    case "yesterday":
      return make("yesterday", new Date(today.getTime() - DAY), today);
    case "30d":
      return make("30d", new Date(tomorrow.getTime() - 30 * DAY), tomorrow);
    case "90d":
      return make("90d", new Date(tomorrow.getTime() - 90 * DAY), tomorrow);
    case "12m":
      return make("12m", new Date(tomorrow.getTime() - 365 * DAY), tomorrow);
    case "24m":
      return make("24m", new Date(tomorrow.getTime() - 730 * DAY), tomorrow);
    case "custom": {
      let from = parseDay(params.from);
      let to = parseDay(params.to);
      if (from && to) {
        if (from > to) [from, to] = [to, from];
        if (to > today) to = today;
        if (from > to) from = to;
        const end = new Date(to.getTime() + DAY);
        const earliest = new Date(end.getTime() - MAX_RANGE_DAYS * DAY);
        return make("custom", from < earliest ? earliest : from, end);
      }
      break;
    }
  }
  return make("7d", new Date(tomorrow.getTime() - 7 * DAY), tomorrow);
}

/**
 * Start time of every bucket in the range that has started by `now`, so charts show zeros
 * for empty buckets but do not draw a flat line into the future.
 */
export function buckets(range: DateRange, now: Date = new Date()): Date[] {
  const step = range.interval === "hour" ? HOUR : DAY;
  const stop = Math.min(range.end.getTime(), now.getTime());
  const out: Date[] = [];
  for (let t = range.start.getTime(); t < stop; t += step) out.push(new Date(t));
  return out;
}

/**
 * The period just before this one, for "vs previous period" deltas. When the range is still
 * in progress (today, last 7 days), only the same elapsed time is compared, so "today so far"
 * is measured against "yesterday up to the same hour".
 */
export function previousRange(range: DateRange, now: Date = new Date()): DateRange {
  const len = range.end.getTime() - range.start.getTime();
  const elapsed = Math.max(0, Math.min(now.getTime(), range.end.getTime()) - range.start.getTime());
  const start = range.start.getTime() - len;
  return { ...range, start: new Date(start), end: new Date(start + elapsed) };
}
