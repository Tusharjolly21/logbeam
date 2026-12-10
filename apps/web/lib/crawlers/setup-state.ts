import { lastSeenDay } from "../dashboard/last-seen";

/**
 * Whether the site reports AI crawlers, for the AI crawlers and AI search pages when a period has no crawler data:
 * - receiving: reports have come in before (`lastDay`), so the period is just quiet;
 * - waiting: a crawler key exists (made on `keyDay`) but no report has arrived yet;
 * - off: no key and no report: the setup steps show.
 */
export type CrawlerSetup = { kind: "receiving"; lastDay: string } | { kind: "waiting"; keyDay: string } | { kind: "off" };

/** `lastRequestAt` and `keyCreatedAt`: a date, null for none, undefined when it could not be read (then read as none). */
export function crawlerSetup(lastRequestAt: Date | null | undefined, keyCreatedAt: Date | null | undefined, timeZone: string, now: Date = new Date()): CrawlerSetup {
  if (lastRequestAt instanceof Date) return { kind: "receiving", lastDay: lastSeenDay(lastRequestAt, timeZone, now) };
  if (keyCreatedAt instanceof Date) return { kind: "waiting", keyDay: lastSeenDay(keyCreatedAt, timeZone, now) };
  return { kind: "off" };
}
