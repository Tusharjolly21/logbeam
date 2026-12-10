import { averageReturn, cohortRate, type Cohort } from "../stats/returning";

/** Week counts the Returning page offers; the first is the default. */
export const RETENTION_WEEK_CHOICES = [12, 8, 26] as const;
export type RetentionWeeks = (typeof RETENTION_WEEK_CHOICES)[number];

export function parseRetentionWeeks(value: string | undefined): RetentionWeeks {
  const n = Number(value);
  return (RETENTION_WEEK_CHOICES as readonly number[]).includes(n) ? (n as RetentionWeeks) : RETENTION_WEEK_CHOICES[0];
}

const DAY_LABEL = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** "Nov 30" for a "YYYY-MM-DD" day. */
export const dayLabel = (day: string): string => DAY_LABEL.format(new Date(`${day}T00:00:00Z`));

/** "YYYY-MM-DD" `n` days after a day. */
const plusDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** "Nov 30 – Dec 6" for the week starting on a Monday. */
export const weekSpan = (monday: string): string => `${dayLabel(monday)} – ${dayLabel(plusDays(monday, 6))}`;

export interface RetentionCell {
  /** Weeks after the cohort's first: 1 is the next week. */
  k: number;
  /** The Monday of the week this cell counts. */
  week: string;
  returned: number;
  /** Share of the cohort, 0-1; null for an empty cohort. */
  rate: number | null;
  /** The week now is in: its number can still grow. */
  inProgress: boolean;
}

export interface RetentionRow {
  week: string;
  visitors: number;
  cells: RetentionCell[];
}

export interface RetentionView {
  rows: RetentionRow[];
  /** Columns after the size column: weeks 1 .. n. */
  columns: number;
  /** Weighted share per week after (see averageReturn), 0-1. */
  average: (number | null)[];
  /** The highest cell rate, so colours spread over the range actually seen. */
  maxRate: number;
  /** New remembered visitors over the whole window. */
  newVisitors: number;
  /** Averages over the cohorts that have finished the week, 0-1. */
  week1: number | null;
  week4: number | null;
}

/** The grid as the page draws it, newest cohort last. The last column of each row is the current week. */
export function retentionView(cohorts: readonly Cohort[]): RetentionView {
  const columns = Math.max(0, cohorts.length - 1);
  // The current week is still running, so the headline numbers skip it: a half-week would drag them down.
  const finished = cohorts.map((c) => ({ ...c, returned: c.returned.slice(0, -1) }));
  const average = averageReturn(cohorts).map((r) => (r === null ? null : r / 100));
  const done = averageReturn(finished).map((r) => (r === null ? null : r / 100));
  let maxRate = 0;
  const rows = cohorts.map((c, i) => ({
    week: c.week,
    visitors: c.visitors,
    cells: c.returned.map((returned, j) => {
      const rate = cohortRate(c, returned);
      const r = rate === null ? null : rate / 100;
      if (r !== null && r > maxRate) maxRate = r;
      return { k: j + 1, week: cohorts[i + j + 1]!.week, returned, rate: r, inProgress: i + j + 1 === cohorts.length - 1 };
    }),
  }));
  return {
    rows,
    columns,
    average,
    maxRate,
    newVisitors: cohorts.reduce((s, c) => s + c.visitors, 0),
    week1: done[0] ?? null,
    week4: done[3] ?? null,
  };
}

/** 0-1 strength of a cell's colour: none for 0, then from a faint wash up to full at the grid's highest rate. */
export function cellStrength(rate: number | null, maxRate: number): number {
  if (rate === null || rate <= 0 || maxRate <= 0) return 0;
  return 0.12 + 0.78 * Math.min(1, rate / maxRate);
}
