import { addDays, bucketStart, formatLocalDate, localDate, startOfLocalDay, type LocalDate } from "./timezone";

/**
 * Date ranges for the dashboard. Days are the site's own calendar days: "today" starts at
 * midnight in the site's time zone (UTC by default), and so does every day bucket. "Last 24
 * hours" is the only preset that is not whole days: it ends with the current local hour.
 */

export type Preset = "24h" | "today" | "yesterday" | "7d" | "30d" | "90d" | "12m" | "24m" | "custom";
export type Interval = "hour" | "day";

export interface DateRange {
  preset: Preset;
  /** Inclusive start. */
  start: Date;
  /** Exclusive end. */
  end: Date;
  interval: Interval;
  /** IANA zone whose calendar days the range and its buckets follow. */
  timeZone: string;
}

export const PRESETS: { value: Exclude<Preset, "custom">; label: string }[] = [
  { value: "24h", label: "Last 24 hours" },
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

/** "2026-12-04" -> Date at 00:00 UTC, or null if not a real date. */
export function parseDay(s: string | undefined): Date | null {
  if (!s || !DATE_RE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || formatDay(d) !== s ? null : d;
}

export function formatDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// 50 hours, so two local days still get hours on the day the clocks go back (25 hours long).
function intervalFor(start: Date, end: Date): Interval {
  return end.getTime() - start.getTime() <= 2 * DAY + 2 * HOUR ? "hour" : "day";
}

const asLocal = (d: Date): LocalDate => ({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });

/**
 * Builds a range from URL search params: ?range=7d, or ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 * (both days inclusive). Anything invalid falls back to the last 7 days.
 *
 * ?range=24h is the 24 local hours ending with the current one (so 24 hourly buckets, the last
 * still in progress). Hours follow the site's time zone, so in a zone like UTC+05:30 they start
 * at half past the UTC hour, the same as the hourly buckets of "today".
 */
export function resolveRange(params: { range?: string; from?: string; to?: string }, now: Date = new Date(), timeZone = "UTC"): DateRange {
  const today = localDate(now, timeZone);
  const day = (n: number) => startOfLocalDay(addDays(today, n), timeZone);
  const make = (preset: Preset, start: Date, end: Date): DateRange => ({ preset, start, end, interval: intervalFor(start, end), timeZone });
  /** The last `n` days, today included. */
  const last = (preset: Preset, n: number) => make(preset, day(1 - n), day(1));

  switch (params.range) {
    case "24h": {
      const hourStart = bucketStart(now.getTime(), "hour", timeZone);
      return make("24h", new Date(hourStart - 23 * HOUR), new Date(hourStart + HOUR));
    }
    case "today":
      return make("today", day(0), day(1));
    case "yesterday":
      return make("yesterday", day(-1), day(0));
    case "30d":
      return last("30d", 30);
    case "90d":
      return last("90d", 90);
    case "12m":
      return last("12m", 365);
    case "24m":
      return last("24m", 730);
    case "custom": {
      const fromDay = parseDay(params.from);
      const toDay = parseDay(params.to);
      if (fromDay && toDay) {
        let from = asLocal(fromDay);
        let to = asLocal(toDay);
        const key = (d: LocalDate) => Date.UTC(d.year, d.month - 1, d.day);
        if (key(from) > key(to)) [from, to] = [to, from];
        if (key(to) > key(today)) to = today;
        if (key(from) > key(to)) from = to;
        const earliest = addDays(to, 1 - MAX_RANGE_DAYS);
        if (key(from) < key(earliest)) from = earliest;
        return make("custom", startOfLocalDay(from, timeZone), startOfLocalDay(addDays(to, 1), timeZone));
      }
      break;
    }
  }
  return last("7d", 7);
}

/**
 * Start time of every bucket in the range that has started by `now`, so charts show zeros
 * for empty buckets but do not draw a flat line into the future.
 */
export function buckets(range: DateRange, now: Date = new Date()): Date[] {
  const stop = Math.min(range.end.getTime(), now.getTime());
  const out: Date[] = [];
  if (range.interval === "hour") {
    for (let t = range.start.getTime(); t < stop; t += HOUR) out.push(new Date(t));
    return out;
  }
  // Local days are 23 to 25 hours long around daylight saving changes, so step by calendar day.
  const first = localDate(range.start, range.timeZone);
  for (let i = 0, t = range.start; t.getTime() < stop; t = startOfLocalDay(addDays(first, ++i), range.timeZone)) out.push(t);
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

/** A custom range over exact instants, counted in `timeZone` (for lookups that are not a picker range). */
export function spanRange(start: Date, end: Date, timeZone = "UTC"): DateRange {
  return { preset: "custom", start, end, interval: "day", timeZone };
}

/** The instant the local day after the one `instant` falls on starts. */
export function endOfLocalDay(instant: Date, timeZone: string): Date {
  return startOfLocalDay(addDays(localDate(instant, timeZone), 1), timeZone);
}

/** First and last day of the range ("YYYY-MM-DD", both inclusive) in its own time zone, for the date inputs. */
export function rangeDays(range: DateRange): { first: string; last: string } {
  return { first: formatLocalDate(localDate(range.start, range.timeZone)), last: formatLocalDate(localDate(new Date(range.end.getTime() - 1), range.timeZone)) };
}

/**
 * The local days lying wholly inside the range ("YYYY-MM-DD", both inclusive), or null when there is none.
 * Imported daily totals have no time of day, so they only count toward days a range covers from start to end.
 */
export function wholeDays(range: DateRange): { first: string; last: string } | null {
  const tz = range.timeZone;
  let first = localDate(range.start, tz);
  if (startOfLocalDay(first, tz).getTime() < range.start.getTime()) first = addDays(first, 1);
  let last = localDate(new Date(range.end.getTime() - 1), tz);
  if (startOfLocalDay(addDays(last, 1), tz).getTime() > range.end.getTime()) last = addDays(last, -1);
  const span = { first: formatLocalDate(first), last: formatLocalDate(last) };
  return span.first <= span.last ? span : null;
}
