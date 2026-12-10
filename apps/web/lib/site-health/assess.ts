import { isDevOrigin, isRefusalSignal, type RefusalSignal, type SiteSignalRecord } from "@logbeam/sites";
import type { ActivitySource, HealthProblem, SiteActivity } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** How far back the job looks for counted visits: a week to compare with, plus the silence itself. */
export const ACTIVITY_WINDOW_MS = 8 * DAY;
/** At most this many past days are compared with. */
export const HISTORY_DAYS = 7;
/** A refusal counts as current while it was seen this recently. */
export const REFUSAL_FRESH_MS = HOUR;
/** A refusal streak that began this close to the last counted visit is taken as the reason counting stopped. */
export const REFUSAL_CORRELATION_MS = 15 * MINUTE;
/** Under this long without a counted visit, a site is never looked at: ingestion can lag a few minutes. */
export const QUIET_MS = 5 * MINUTE;
/** Never call a site stopped before this long without a counted visit. */
export const MIN_SILENCE_MS = HOUR;
/**
 * A site is stopped once the silence would usually hold at least this many visits. With visits arriving at random,
 * missing 10 expected ones by chance happens about once in 22,000 checks, so this almost never fires falsely.
 */
export const STOPPED_MIN_EXPECTED = 10;
/** With refusals as evidence, fewer missing visits are enough. */
export const REFUSED_MIN_EXPECTED = 3;
/** A Product mode site's tag counts as missing ids while ids_missing was seen this recently. */
export const IDS_WARNING_MS = 7 * DAY;

/** Whole days of history before `start` that can be compared with, at most HISTORY_DAYS. */
function historyDays(activity: SiteActivity, start: Date): number {
  return Math.min(HISTORY_DAYS, Math.floor((start.getTime() - activity.firstAt.getTime()) / DAY));
}

/** The rate so far, for a site with under a day of history: its only evidence. */
function flatRate(activity: SiteActivity): number {
  return activity.events / Math.max(activity.lastAt.getTime() - activity.firstAt.getTime(), HOUR);
}

/**
 * The most `expectedVisits` can be, from the window's totals alone (no query): lets the job skip the many quiet small
 * sites that could never reach a threshold.
 */
export function maxExpectedVisits(activity: SiteActivity, start: Date, now: Date): number {
  const silence = now.getTime() - start.getTime();
  if (silence <= 0) return 0;
  const days = historyDays(activity, start);
  if (days < 1) return flatRate(activity) * silence;
  return silence < DAY ? activity.events / days : (activity.events / days) * (silence / DAY);
}

/**
 * Visits the site would usually have got from `start` to `now`. With a day or more of history: the same clock hours on
 * up to 7 earlier days (so a site that is quiet at night is not called stopped at night). For a silence of a day or
 * more: the daily average times its length. With under a day of history: its rate so far, the only evidence there is.
 */
export async function expectedVisits(source: ActivitySource, activity: SiteActivity, start: Date, now: Date): Promise<number> {
  const silence = now.getTime() - start.getTime();
  if (silence <= 0) return 0;
  const days = historyDays(activity, start);
  if (days < 1) return flatRate(activity) * silence;
  if (silence < DAY) return (await source.countSameHours(activity.siteId, start, now, days)) / days;
  const before = await source.count(activity.siteId, new Date(start.getTime() - days * DAY), start);
  return (before / days) * (silence / DAY);
}

const newestFirst = (a: SiteSignalRecord, b: SiteSignalRecord) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime();

export type RefusalRecord = SiteSignalRecord & { signal: RefusalSignal };

/** A refusal the owner should hear about: not their own machine (localhost, a private IP), which is never counted. */
const worthTelling = (s: RefusalRecord) => !(s.signal === "origin_not_allowed" && isDevOrigin(s.detail));

/** Refusals seen in the last hour and after the last counted visit, newest first. */
export function currentRefusals(signals: readonly SiteSignalRecord[], lastEventAt: Date | null, now: Date): RefusalRecord[] {
  return signals
    .filter((s): s is RefusalRecord => isRefusalSignal(s.signal))
    .filter(worthTelling)
    .filter((s) => now.getTime() - s.lastSeenAt.getTime() <= REFUSAL_FRESH_MS)
    .filter((s) => !lastEventAt || s.lastSeenAt > lastEventAt)
    .sort(newestFirst);
}

/**
 * Whether a live site (one with counted visits in the window) has a problem now. Refusals only count when they began
 * around the time counting stopped: a developer's localhost or a translation proxy is refused every day while the
 * real site counts fine, and must never raise an alarm.
 */
export async function assessSite(
  source: ActivitySource,
  activity: SiteActivity,
  signals: readonly SiteSignalRecord[],
  now: Date,
): Promise<HealthProblem | null> {
  const last = activity.lastAt;
  const silence = now.getTime() - last.getTime();
  if (silence < QUIET_MS) return null;
  const refusal = currentRefusals(signals, last, now).find((s) => s.firstSeenAt.getTime() >= last.getTime() - REFUSAL_CORRELATION_MS);
  const bar = refusal ? REFUSED_MIN_EXPECTED : silence >= MIN_SILENCE_MS ? STOPPED_MIN_EXPECTED : Infinity;
  if (maxExpectedVisits(activity, last, now) < bar) return null;
  const expected = await expectedVisits(source, activity, last, now);
  if (refusal && expected >= REFUSED_MIN_EXPECTED) {
    return { kind: "refused", reason: refusal.signal, detail: refusal.detail, lastEventAt: last };
  }
  if (silence >= MIN_SILENCE_MS && expected >= STOPPED_MIN_EXPECTED) {
    return { kind: "stopped", lastEventAt: last, usualPerHour: expected / (silence / HOUR) };
  }
  return null;
}

/** A Product mode site whose tag still sends no visitor ids (it needs data-mode="product"). */
export function tagNeedsIds(mode: string, signals: readonly SiteSignalRecord[], now: Date): boolean {
  if (mode !== "product") return false;
  const missing = signals.find((s) => s.signal === "ids_missing");
  if (!missing || now.getTime() - missing.lastSeenAt.getTime() > IDS_WARNING_MS) return false;
  const present = signals.find((s) => s.signal === "ids_present");
  return !present || present.lastSeenAt < missing.lastSeenAt;
}
