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
 * Never call a site stopped before it has this many whole days of visits to compare with. A new site's first visits
 * are mostly its owner trying the tag, which says nothing about how many visitors it gets.
 */
export const STOPPED_MIN_HISTORY_DAYS = 3;
/**
 * A site is stopped once the silence would hold at least this many visits even on its second-quietest recent day.
 * Visits (sessions) arrive independently, so missing 10 by chance happens about once in 22,000 checks; judging by a
 * quiet day rather than the average keeps a launch-day spike or a weekday rush from setting the bar.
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

/** The rate so far, for a site with under a day of history: its only evidence (only used with refusals). */
function flatRate(activity: SiteActivity): number {
  return activity.events / Math.max(activity.lastAt.getTime() - activity.firstAt.getTime(), HOUR);
}

/**
 * The second-lowest of the days (the lowest when there is one): one odd day, such as an outage or a holiday, does not
 * lower the bar, while a quiet weekend (two days) does, so a weekday site is not called stopped on a Sunday.
 */
export function quietDay(perDay: readonly number[]): number {
  if (perDay.length === 0) return 0;
  const sorted = [...perDay].sort((a, b) => a - b);
  return sorted[Math.min(1, sorted.length - 1)]!;
}

/**
 * The most `expectedVisits` can be, from the window's totals alone (no query): lets the job skip the many quiet small
 * sites that could never reach a threshold. Visits never outnumber events, and the second-lowest of n days is at most
 * their total over n - 1.
 */
export function maxExpectedVisits(activity: SiteActivity, start: Date, now: Date): number {
  const silence = now.getTime() - start.getTime();
  if (silence <= 0) return 0;
  const days = historyDays(activity, start);
  if (days < 1) return flatRate(activity) * silence;
  const perDay = activity.events / Math.max(1, days - 1);
  return silence < DAY ? perDay : perDay * (silence / DAY);
}

/**
 * Visits the site would get from `start` to `now` on a quiet day. With a day or more of history: the same clock hours
 * on up to 7 earlier days, taking the second-quietest (so a site that is quiet at night is not called stopped at night,
 * nor a spiky one after its spike). For a silence of a day or more: that quiet day's total times the silence's length.
 * With under a day of history: its rate so far, the only evidence there is.
 */
export async function expectedVisits(source: ActivitySource, activity: SiteActivity, start: Date, now: Date): Promise<number> {
  const silence = now.getTime() - start.getTime();
  if (silence <= 0) return 0;
  const days = historyDays(activity, start);
  if (days < 1) return flatRate(activity) * silence;
  const perDay = quietDay(await source.visitsByDay(activity.siteId, start, Math.min(silence, DAY), days));
  return silence < DAY ? perDay : perDay * (silence / DAY);
}

/**
 * Whether the job can tell that a site is not stopped: it has the days of history the rule needs, or the window shows
 * its whole history (its first visit is well inside it, so it is a new site rather than one gone quiet for days).
 * When neither holds, a "stopped" verdict stays as it was.
 */
export function canTellIfStopped(activity: SiteActivity, now: Date): boolean {
  if (historyDays(activity, activity.lastAt) >= STOPPED_MIN_HISTORY_DAYS) return true;
  return activity.firstAt.getTime() >= now.getTime() - ACTIVITY_WINDOW_MS + DAY;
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
 * Whether a live site (one with counted visits in the window) has a problem now. Silence alone is never enough for a
 * site that is new or small: it is called stopped only after an hour, with days of history, and when even its quiet
 * days would have brought several visits by now. Refusals only count when they began around the time counting stopped:
 * a developer's localhost or a translation proxy is refused every day while the real site counts fine, and must never
 * raise an alarm.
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
  const mayBeStopped = silence >= MIN_SILENCE_MS && historyDays(activity, last) >= STOPPED_MIN_HISTORY_DAYS;
  const bar = refusal ? REFUSED_MIN_EXPECTED : mayBeStopped ? STOPPED_MIN_EXPECTED : Infinity;
  if (maxExpectedVisits(activity, last, now) < bar) return null;
  const expected = await expectedVisits(source, activity, last, now);
  if (refusal && expected >= REFUSED_MIN_EXPECTED) {
    return { kind: "refused", reason: refusal.signal, detail: refusal.detail, lastEventAt: last };
  }
  if (mayBeStopped && expected >= STOPPED_MIN_EXPECTED) {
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
