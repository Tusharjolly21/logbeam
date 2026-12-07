import { localFields, startOfLocalDay } from "../timezone";
import type { DateRange } from "../range";
import type { ReportFrequency } from "./types";

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Reports go out at this hour of the site's time zone, unless the period closes later in the day. */
export const SEND_HOUR = 8;
/** A report that could not go out in this long after its send time is skipped: it would be stale news. */
export const SEND_WINDOW_MS = 3 * DAY;

/** The period a report covers and the one before it, for the changes. Both are whole UTC days, like the dashboard. */
export interface ReportPeriod {
  frequency: ReportFrequency;
  range: DateRange;
  previous: DateRange;
}

const utcMidnight = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const days = (preset: DateRange["preset"], start: Date, end: Date): DateRange => ({ preset, start, end, interval: "day" });

/**
 * The last full week (Monday to Sunday) or calendar month that ended at or before `now`. Days are UTC
 * days, the same as the dashboard's, so the numbers match what the "Open dashboard" link shows.
 */
export function lastFullPeriod(frequency: ReportFrequency, now: Date): ReportPeriod {
  if (frequency === "weekly") {
    const today = utcMidnight(now);
    const sinceMonday = (today.getUTCDay() + 6) % 7;
    const end = new Date(today.getTime() - sinceMonday * DAY);
    const start = new Date(end.getTime() - 7 * DAY);
    return { frequency, range: days("custom", start, end), previous: days("custom", new Date(start.getTime() - 7 * DAY), start) };
  }
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 1, 1));
  const before = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1));
  return { frequency, range: days("custom", start, end), previous: days("custom", before, start) };
}

/**
 * When the report for a period goes out: as soon as the period closes, but not before 8 AM in the
 * site's time zone. So Kolkata gets Monday's report at 8:00 local (02:30 UTC), Sydney at once
 * (10:00 local), and New York on Monday 8:00 local rather than Sunday evening.
 */
export function sendTime(periodEnd: Date, timeZone: string): Date {
  let local = localFields(periodEnd, timeZone);
  // West of UTC the period closes on the local day before: the report waits for that next morning.
  const nextLocalDay = local.day !== periodEnd.getUTCDate();
  if (!nextLocalDay && local.hour >= SEND_HOUR) return periodEnd;
  if (nextLocalDay) local = localFields(new Date(periodEnd.getTime() + DAY), timeZone);
  // Daylight saving can make this an hour off on a switch night, which is fine for an email.
  const at = new Date(startOfLocalDay(local, timeZone).getTime() + SEND_HOUR * HOUR);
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
  const current = lastFullPeriod(frequency, now);
  const at = sendTime(current.range.end, timeZone);
  if (at > now) return at;
  // The current period's report is already out: the next one closes a week or a month later.
  const nextEnd = frequency === "weekly" ? new Date(current.range.end.getTime() + 7 * DAY) : new Date(Date.UTC(current.range.end.getUTCFullYear(), current.range.end.getUTCMonth() + 1, 1));
  return sendTime(nextEnd, timeZone);
}
