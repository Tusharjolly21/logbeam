import { bucketEnd, type DateRange, type Interval } from "../range";
import { zoneOffsetLabel } from "../timezone-names";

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
    // Times of day name their zone: the site's days may not start on the reader's clock.
    const zone = zoneOffsetLabel(tz, previous.end);
    return sameDay
      ? `Compared with ${day.format(previous.start)}, ${time.format(previous.start)} – ${time.format(previous.end)} ${zone}`
      : `Compared with ${day.format(previous.start)}, ${time.format(previous.start)} – ${day.format(previous.end)}, ${time.format(previous.end)} ${zone}`;
  }
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", year: "numeric" });
  // Intl puts thin spaces around the dash; plain ones read the same in every font and in email.
  return `Compared with ${fmt.formatRange(previous.start, new Date(previous.end.getTime() - 1)).replace(/[\u2009\u202f]/g, " ")}`;
}

/**
 * Whether the period a change is measured against lies wholly before LogBeam counted the site's first visit, so an
 * empty "before" means "not counted yet" rather than "nobody came". Pass the first visit, not the day the site was
 * added: the script often goes in later. Imported history counts: then `previousVisitors` is not 0.
 */
export function beforeTracking(previous: DateRange, previousVisitors: number, trackingSince: Date): boolean {
  return previousVisitors === 0 && previous.end.getTime() <= trackingSince.getTime();
}


/**
 * How many points at the start of a chart lie wholly before counting began (`since`, the first visit), so the chart
 * can mark them "not counted yet" instead of passing their zeros off as quiet days. `times` are the buckets' starts
 * in order; the count stops at the first point with data (imported history), and at the bucket counting began in.
 */
export function notCountedPoints(times: readonly string[], values: readonly number[], since: Date, interval: Interval, timeZone = "UTC"): number {
  let n = 0;
  for (let i = 0; i < times.length; i++) {
    const end = i + 1 < times.length ? Date.parse(times[i + 1]!) : bucketEnd(Date.parse(times[i]!), interval, timeZone);
    if (end > since.getTime() || (values[i] ?? 0) > 0) break;
    n = i + 1;
  }
  return n;
}

/** "Dec 9 at 4:10 PM UTC+5:30": when a site started being counted, on the viewer's clock (`tz`). */
export function trackingSinceLabel(since: Date, tz: string): string {
  const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(since);
  return `${day} at ${clock(tz)(since)} ${zoneOffsetLabel(tz, since)}`;
}
