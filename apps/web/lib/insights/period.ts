import type { DateRange } from "../range";

const DAY = 86_400_000;

/**
 * "Compared with Nov 1 – Nov 30" or, for a period under two days, "Compared with Dec 7, 00:00 – 14:20": the
 * period the explanation compares with, in the site's time zone. The end is exclusive, so the last instant shown
 * is a minute (or a day) before it.
 */
export function comparedWith(previous: DateRange): string {
  const tz = previous.timeZone;
  const span = previous.end.getTime() - previous.start.getTime();
  if (span <= 0) return "Compared with the period before";
  if (span < 2 * DAY) {
    const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" });
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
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
