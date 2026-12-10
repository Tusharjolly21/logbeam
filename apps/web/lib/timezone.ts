/**
 * Calendar math in an IANA time zone, without a date library. All instants are `Date`s (UTC).
 * Used for per-site reporting time zones; everything defaults to "UTC".
 */

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export interface LocalDate {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(tz, f);
  }
  return f;
}

/** Wall-clock fields of an instant in `tz`. */
export function localFields(instant: Date, tz: string): LocalDate & { hour: number; minute: number; second: number } {
  const p: Record<string, number> = {};
  for (const part of formatter(tz).formatToParts(instant)) if (part.type !== "literal") p[part.type] = Number(part.value);
  return { year: p.year!, month: p.month!, day: p.day!, hour: p.hour!, minute: p.minute!, second: p.second! };
}

/** Milliseconds `tz` is ahead of UTC at that instant. */
function offsetMs(instant: Date, tz: string): number {
  const f = localFields(instant, tz);
  return Date.UTC(f.year, f.month - 1, f.day, f.hour, f.minute, f.second) - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The instant a local calendar day starts. Days may overflow (day 0 is the last day of the previous month). */
export function startOfLocalDay({ year, month, day }: LocalDate, tz: string): Date {
  const wall = Date.UTC(year, month - 1, day);
  // Two passes settle the offset when it changes (daylight saving) between the guess and the answer.
  let t = wall - offsetMs(new Date(wall), tz);
  t = wall - offsetMs(new Date(t), tz);
  return new Date(t);
}

/** Weekday of a calendar day, 0 = Monday ... 6 = Sunday. */
export function weekdayMonday0({ year, month, day }: LocalDate): number {
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/** The local calendar day an instant falls on. */
export function localDate(instant: Date, tz: string): LocalDate {
  const { year, month, day } = localFields(instant, tz);
  return { year, month, day };
}

/** `n` calendar days after `date` (negative goes back), normalised through the calendar. */
export function addDays({ year, month, day }: LocalDate, n: number): LocalDate {
  const d = new Date(Date.UTC(year, month - 1, day + n));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** "2026-12-04" for a calendar day. */
export function formatLocalDate({ year, month, day }: LocalDate): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Offsets only change on quarter-hour boundaries, so one lookup per quarter hour is exact.
const QUARTER = 900_000;
const offsets = new Map<string, number>();
function cachedOffset(ms: number, tz: string): number {
  const key = `${tz}|${Math.floor(ms / QUARTER)}`;
  let o = offsets.get(key);
  if (o === undefined) {
    if (offsets.size > 50_000) offsets.clear();
    o = offsetMs(new Date(Math.floor(ms / QUARTER) * QUARTER), tz);
    offsets.set(key, o);
  }
  return o;
}

/**
 * "YYYY-MM-DD" of the local day an ISO instant falls on: the key for "one visitor per day".
 * UTC is a plain slice, so the default path stays as fast as before.
 */
export function localDayKey(iso: string, tz: string): string {
  if (tz === "UTC") return iso.slice(0, 10);
  const ms = Date.parse(iso);
  return new Date(ms + cachedOffset(ms, tz)).toISOString().slice(0, 10);
}

/**
 * Start of the local hour, day, week (Monday) or month an instant falls in. Weeks start on Monday, as in
 * ClickHouse's toMonday and ISO 8601.
 */
export function bucketStart(ms: number, interval: "hour" | "day" | "week" | "month", tz: string): number {
  const offset = tz === "UTC" ? 0 : cachedOffset(ms, tz);
  const wall = ms + offset;
  if (interval === "hour") return wall - (((wall % 3_600_000) + 3_600_000) % 3_600_000) - offset;
  const d = new Date(wall);
  const day: LocalDate = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
  if (interval === "week") return startOfLocalDay(addDays(day, -weekdayMonday0(day)), tz).getTime();
  if (interval === "month") return startOfLocalDay({ ...day, day: 1 }, tz).getTime();
  return startOfLocalDay(day, tz).getTime();
}
