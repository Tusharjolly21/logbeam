import type { DateRange } from "../range";

const DAY = 86_400_000;

/** "2:20 PM", the same 12-hour clock as every other time on the dashboard. */
function clock(tz: string): (d: Date) => string {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
  return (d) => f.format(d).replace(/\u202f/g, " ");
}

/**
 * "Compared with Nov 1 – Nov 30" or, for a period under two days, "Compared with Dec 7, 12:00 AM – 2:20 PM": the
 * period the explanation compares with, in the site's time zone. The end is exclusive, so the last instant shown
 * is a minute (or a day) before it.
 */
export function comparedWith(previous: DateRange): string {
  const tz = previous.timeZone;
  const span = previous.end.getTime() - previous.start.getTime();
  if (span <= 0) return "Compared with the period before";
  if (span < 2 * DAY) {
    const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" });
    const time = { format: clock(tz) };
    const last = new Date(previous.end.getTime() - 60_000);
    const sameDay = day.format(previous.start) === day.format(last);
    return sameDay
      ? `Compared with ${day.format(previous.start)}, ${time.format(previous.start)} – ${time.format(previous.end)}`
      : `Compared with ${day.format(previous.start)}, ${time.format(previous.start)} – ${day.format(previous.end)}, ${time.format(previous.end)}`;
  }
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", year: "numeric" });
  // Intl puts thin spaces around the dash; plain ones read the same in every font and in email.
  return `Compared with ${fmt.formatRange(previous.start, new Date(previous.end.getTime() - 1)).replace(/[\u2009\u202f]/g, " ")}`;
}

/**
 * Whether the period a change is measured against lies wholly before the site was added, so an empty "before"
 * means "not counted yet" rather than "nobody came". Imported history counts: then `previousVisitors` is not 0.
 */
export function beforeTracking(previous: DateRange, previousVisitors: number, trackingSince: Date): boolean {
  return previousVisitors === 0 && previous.end.getTime() <= trackingSince.getTime();
}

/** "Dec 9 at 4:10 PM": when a site started being counted, in its own time zone. */
export function trackingSinceLabel(since: Date, tz: string): string {
  const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(since);
  return `${day} at ${clock(tz)(since)}`;
}
