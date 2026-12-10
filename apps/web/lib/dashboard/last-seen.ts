/**
 * "Dec 9", in the site's time zone, for a feature that is set up but quiet in the period on screen ("the last one
 * came in on Dec 9"). The year is added when it is not the current one.
 */
export function lastSeenDay(at: Date, timeZone: string, now: Date = new Date()): string {
  const year = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric" });
  const withYear = year.format(at) !== year.format(now);
  return new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) }).format(at);
}

/**
 * What an empty report shows. "quiet": the feature has sent data before, just not in this period, so it says when
 * the last data came in instead of asking to set it up again. "setup": it has never sent data (`neverSeen`), or
 * storage could not tell, so its setup steps show.
 */
export type EmptyReport = { kind: "setup"; neverSeen: boolean } | { kind: "quiet"; lastDay: string };

/** `lastSeen` as readLastSeen gives it: a date, null for never, undefined when it could not be read. */
export function emptyReport(lastSeen: Date | null | undefined, timeZone: string, now: Date = new Date()): EmptyReport {
  if (lastSeen instanceof Date) return { kind: "quiet", lastDay: lastSeenDay(lastSeen, timeZone, now) };
  return { kind: "setup", neverSeen: lastSeen === null };
}
