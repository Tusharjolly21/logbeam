import { addDays, localDate, startOfLocalDay, type LocalDate } from "../timezone";
import type { DateRange } from "../range";
import type { ReportFrequency } from "./types";

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Reports go out at this hour of the site's time zone, the morning after the period closes. */
export const SEND_HOUR = 8;
/** A report that could not go out in this long after its send time is skipped: it would be stale news. */
export const SEND_WINDOW_MS = 3 * DAY;

/** The period a report covers and the one before it, for the changes. Both are whole days in the site's time zone, like the dashboard. */
export interface ReportPeriod {
  frequency: ReportFrequency;
  range: DateRange;
  previous: DateRange;
}

/** The first day of the week (Monday) or month that `day` falls in, moved `n` weeks or months. */
function periodStart(frequency: ReportFrequency, day: LocalDate, n: number): LocalDate {
  if (frequency === "weekly") {
    const sinceMonday = (new Date(Date.UTC(day.year, day.month - 1, day.day)).getUTCDay() + 6) % 7;
    return addDays(day, n * 7 - sinceMonday);
  }
  const d = new Date(Date.UTC(day.year, day.month - 1 + n, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: 1 };
}

/**
 * The last full week (Monday to Sunday) or calendar month that ended at or before `now`, in the
 * site's time zone, so the numbers match what the "Open dashboard" link shows.
 */
export function lastFullPeriod(frequency: ReportFrequency, now: Date, timeZone = "UTC"): ReportPeriod {
  const today = localDate(now, timeZone);
  const at = (n: number) => startOfLocalDay(periodStart(frequency, today, n), timeZone);
  const range = (start: Date, end: Date): DateRange => ({ preset: "custom", start, end, interval: "day", timeZone });
  return { frequency, range: range(at(-1), at(0)), previous: range(at(-2), at(-1)) };
}

/**
 * When the report for a period goes out: 8 AM in the site's time zone on the morning the period
 * closes (it closes at that local midnight). So Kolkata gets Monday's report at 8:00 local (02:30 UTC)
 * and New York at 8:00 local (13:00 UTC).
 */
export function sendTime(periodEnd: Date, timeZone: string): Date {
  // Daylight saving can make this an hour off on a switch night, which is fine for an email.
  const at = new Date(startOfLocalDay(localDate(periodEnd, timeZone), timeZone).getTime() + SEND_HOUR * HOUR);
  return at < periodEnd ? periodEnd : at;
}

/**
 * Whether the report for `period` should go out now to someone who subscribed at `subscribedAt`.
 * Periods that closed before they subscribed are never sent, so the first report is the next one.
 */
export function isDue(period: ReportPeriod, timeZone: string, subscribedAt: Date, now: Date): boolean {
  if (period.range.end <= subscribedAt) return false;
  const at = sendTime(period.range.end, timeZone).getTime();
  return now.getTime() >= at && now.getTime() < at + SEND_WINDOW_MS;
}

/** The next time a report of this kind is sent for a site, for the settings page ("Next: Mon, Dec 14"). */
export function nextSendTime(frequency: ReportFrequency, timeZone: string, now: Date): Date {
  const current = lastFullPeriod(frequency, now, timeZone);
  const at = sendTime(current.range.end, timeZone);
  if (at > now) return at;
  // The current period's report is already out: the next one closes a week or a month later.
  return sendTime(startOfLocalDay(periodStart(frequency, localDate(now, timeZone), 1), timeZone), timeZone);
}
