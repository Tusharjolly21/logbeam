/**
 * New and returning visitors, and weekly retention (who comes back in the weeks after their first visit).
 *
 * Only a visitor id the browser keeps (Product mode's anonymous id) can tell a returning visitor from a new one.
 * Private mode gives each visitor a new id every day (privateVisitorId in @logbeam/shared: 32 lowercase hex
 * characters), so the same person on two days looks like two people. Those visits are counted as "unknown", never
 * as new: a site that turns Product mode on part way through a period gets an honest split instead of a flood of
 * "new" visitors.
 *
 * The unit is the visit (one visitor on one day in the site's time zone), the same unit as the overview's Visitors,
 * so new + returning + unknown adds up to it for the same filters. A visit is returning when the visitor had a page
 * view on an earlier day, at any time before (not just inside the chosen period).
 *
 * The rules here are the reference: ClickHouseStats (one query) and MemoryStats (plain code) both follow them, and
 * the parity test checks they agree.
 */
import { addDays, formatLocalDate, localDate, startOfLocalDay, weekdayMonday0, type LocalDate } from "../timezone";
import type { DateRange } from "../range";
import type { Filter } from "./filters";

/** What the "Visitor" filter can be set to. Unknown visits are left out of "is new" and kept by "is not new". */
export const VISITOR_KINDS = ["new", "returning"] as const;
export type VisitorKind = (typeof VISITOR_KINDS)[number];
/** A visit's kind, including the ones that cannot be told apart. */
export type VisitKind = VisitorKind | "unknown";

export const isVisitorKind = (value: unknown): value is VisitorKind => typeof value === "string" && (VISITOR_KINDS as readonly string[]).includes(value);

const DAILY_ID_RE = /^[0-9a-f]{32}$/;

/** Whether an id is Private mode's daily one, which cannot say whether the visitor came before. */
export const isDailyId = (visitorId: string): boolean => DAILY_ID_RE.test(visitorId);

/** A visit's kind from its day and the day its visitor was first seen (both "YYYY-MM-DD" in the site's zone). */
export function visitKind(visitorId: string, day: string, firstDay: string): VisitKind {
  if (isDailyId(visitorId)) return "unknown";
  return firstDay < day ? "returning" : "new";
}

export interface ReturningSplit {
  /** Visits by a remembered visitor on the day they were first seen. */
  new: number;
  /** Visits by a remembered visitor who had been on the site on an earlier day. */
  returning: number;
  /** Visits under a daily id (Private mode): nobody can say whether they came before. */
  unknown: number;
}

export const EMPTY_SPLIT: ReturningSplit = { new: 0, returning: 0, unknown: 0 };

/** Visits whose kind is known: the base the returning share is a share of. */
export const knownVisits = (s: ReturningSplit): number => s.new + s.returning;

/** Returning visits as a share of the known ones, 0-100; null when none is known. */
export function returningShare(s: ReturningSplit): number | null {
  const known = knownVisits(s);
  return known === 0 ? null : (s.returning / known) * 100;
}

/** One week's new visitors and how many of them came back in each later week. */
export interface Cohort {
  /** The Monday the week starts on, "YYYY-MM-DD" in the site's time zone. */
  week: string;
  /** Remembered visitors whose first visit ever was in this week. */
  visitors: number;
  /**
   * `returned[k - 1]`: how many of them visited in week k after it (k = 1 for the next week), for every week that
   * has started by now. The last one is the current week, still in progress.
   */
  returned: number[];
}

export interface RetentionWindow {
  /** The Monday of each week, oldest first; the last is the week `now` is in. */
  weeks: string[];
  /** When the first week starts (local midnight on its Monday). */
  start: Date;
}

/** Most weeks the retention grid reads. */
export const MAX_RETENTION_WEEKS = 26;

const parseDay = (day: string): LocalDate => ({ year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)), day: Number(day.slice(8, 10)) });

/** The Monday of the week a local day ("YYYY-MM-DD") is in. Mirrors ClickHouse's toMonday. */
export function mondayOf(day: string): string {
  const d = parseDay(day);
  return formatLocalDate(addDays(d, -weekdayMonday0(d)));
}

/** The last `weeks` weeks (Monday to Sunday in `timeZone`) up to the one `now` is in. */
export function retentionWindow(now: Date, timeZone: string, weeks: number): RetentionWindow {
  const n = Math.min(Math.max(Math.floor(weeks), 1), MAX_RETENTION_WEEKS);
  const today = localDate(now, timeZone);
  const thisMonday = addDays(today, -weekdayMonday0(today));
  const list = Array.from({ length: n }, (_, i) => formatLocalDate(addDays(thisMonday, (i - n + 1) * 7)));
  return { weeks: list, start: startOfLocalDay(parseDay(list[0]!), timeZone) };
}

/** How many remembered visitors first seen in `firstWeek` visited in `week`. */
export interface CohortCount {
  firstWeek: string;
  week: string;
  visitors: number;
}

/**
 * The grid from per-(first week, active week) counts: one cohort per week of the window, oldest first, each with a
 * number for every later week that has started. A visitor is always active in their first week, so that count is the
 * cohort's size. Counts outside the window are ignored.
 */
export function buildCohorts(weeks: readonly string[], counts: readonly CohortCount[]): Cohort[] {
  const index = new Map(weeks.map((w, i) => [w, i]));
  const grid = weeks.map(() => weeks.map(() => 0));
  for (const c of counts) {
    const from = index.get(c.firstWeek);
    const to = index.get(c.week);
    if (from === undefined || to === undefined || to < from) continue;
    grid[from]![to] = c.visitors;
  }
  return weeks.map((week, i) => ({ week, visitors: grid[i]![i]!, returned: grid[i]!.slice(i + 1) }));
}

/** Share of a cohort that came back in a week, 0-100; null for an empty cohort. */
export const cohortRate = (cohort: Cohort, returned: number): number | null => (cohort.visitors === 0 ? null : (returned / cohort.visitors) * 100);

/**
 * Across all cohorts, the share that came back k weeks after their first (k = 1, 2...), weighted by cohort size and
 * counting only cohorts that have reached week k. Null where no cohort has.
 */
export function averageReturn(cohorts: readonly Cohort[]): (number | null)[] {
  const longest = Math.max(0, ...cohorts.map((c) => c.returned.length));
  return Array.from({ length: longest }, (_, k) => {
    let base = 0;
    let back = 0;
    for (const c of cohorts) {
      if (c.returned.length <= k || c.visitors === 0) continue;
      base += c.visitors;
      back += c.returned[k]!;
    }
    return base === 0 ? null : (back / base) * 100;
  });
}

export interface ReturningStats {
  /**
   * Visits in the range split into new, returning and unknown (see the top of this file). `filters` narrow the visits
   * like everywhere else; with none, the three add up to the overview's Visitors.
   */
  returningSplit(siteId: string, range: DateRange, filters?: readonly Filter[]): Promise<ReturningSplit>;
  /** Weekly cohorts of remembered visitors over the last `weeks` weeks in `timeZone`, oldest first (see buildCohorts). */
  weeklyRetention(siteId: string, weeks: number, now: Date, timeZone: string): Promise<Cohort[]>;
}
