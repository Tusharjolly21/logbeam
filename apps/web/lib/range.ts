import { addDays, bucketStart, formatLocalDate, localDate, startOfLocalDay, type LocalDate } from "./timezone";

/**
 * Date ranges for the dashboard. Days are the site's own calendar days: "today" starts at
 * midnight in the site's time zone (UTC by default), and so does every day bucket. "Last 24
 * hours" is the only preset that is not whole days: it ends with the current local hour.
 */

export type Preset = "24h" | "today" | "yesterday" | "7d" | "30d" | "90d" | "12m" | "24m" | "custom";
/** How the chart groups time: one point per local hour, day, week (from Monday) or calendar month. */
export type Interval = "hour" | "day" | "week" | "month";

export const INTERVAL_LABELS: Record<Interval, string> = { hour: "Hours", day: "Days", week: "Weeks", month: "Months" };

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
const HOURS_ONLY = 2 * DAY + 2 * HOUR;

/**
 * The groupings that make sense for a range, the default first: hours up to two days, days up to about a
 * month and a half, weeks up to about half a year, months beyond (Last 12 and 24 months), the way Plausible and
 * Fathom pick them. Each list stays readable: at most about 170 points (a week of hours, 24 months of days is the
 * exception people choose themselves).
 */
export function intervalsFor(start: Date, end: Date): Interval[] {
  const span = end.getTime() - start.getTime();
  if (span <= HOURS_ONLY) return ["hour"];
  if (span <= 8 * DAY) return ["day", "hour"];
  if (span <= 45 * DAY) return ["day", "week"];
  if (span <= 200 * DAY) return ["week", "day", "month"];
  return ["month", "week", "day"];
}

/** The groupings offered for a range, in the order a switch shows them (finest first). */
export function intervalChoices(range: Pick<DateRange, "start" | "end">): Interval[] {
  const order: Interval[] = ["hour", "day", "week", "month"];
  const allowed = intervalsFor(range.start, range.end);
  return order.filter((i) => allowed.includes(i));
}

function isInterval(v: string | undefined): v is Interval {
  return v === "hour" || v === "day" || v === "week" || v === "month";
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
export function resolveRange(params: { range?: string; from?: string; to?: string; interval?: string }, now: Date = new Date(), timeZone = "UTC"): DateRange {
  const today = localDate(now, timeZone);
  const day = (n: number) => startOfLocalDay(addDays(today, n), timeZone);
  // ?interval= picks another grouping when the range offers it; otherwise the range's default.
  const make = (preset: Preset, start: Date, end: Date): DateRange => {
    const allowed = intervalsFor(start, end);
    const interval = isInterval(params.interval) && allowed.includes(params.interval) ? params.interval : allowed[0]!;
    return { preset, start, end, interval, timeZone };
  };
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
  if (range.interval === "week" || range.interval === "month") {
    // The first bucket starts with the range (a part week or month), the rest on Mondays or on the 1st.
    for (let t = range.start.getTime(); t < stop; t = nextBucket(t, range.interval, range.timeZone)) out.push(new Date(t));
    return out;
  }
  // Local days are 23 to 25 hours long around daylight saving changes, so step by calendar day.
  const first = localDate(range.start, range.timeZone);
  for (let i = 0, t = range.start; t.getTime() < stop; t = startOfLocalDay(addDays(first, ++i), range.timeZone)) out.push(t);
  return out;
}

/** The start of the local week or month after the one `ms` falls in. */
function nextBucket(ms: number, interval: "week" | "month", tz: string): number {
  const start = localDate(new Date(bucketStart(ms, interval, tz)), tz);
  const next = interval === "week" ? addDays(start, 7) : { year: start.month === 12 ? start.year + 1 : start.year, month: (start.month % 12) + 1, day: 1 };
  return startOfLocalDay(next, tz).getTime();
}

/** The exclusive end of the local hour, day, week or month `ms` falls in: when the next one starts. */
export function bucketEnd(ms: number, interval: Interval, tz: string): number {
  if (interval === "hour") return bucketStart(ms, "hour", tz) + HOUR;
  if (interval === "day") return startOfLocalDay(addDays(localDate(new Date(ms), tz), 1), tz).getTime();
  return nextBucket(ms, interval, tz);
}

/**
 * The bucket an instant falls in, as its start: like `bucketStart`, except that a week or month that began
 * before the range is cut to the range's start, matching `buckets`.
 */
export function rangeBucket(ms: number, range: Pick<DateRange, "interval" | "timeZone" | "start">): number {
  return Math.max(bucketStart(ms, range.interval, range.timeZone), range.start.getTime());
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
