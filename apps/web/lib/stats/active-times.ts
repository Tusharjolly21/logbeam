import { localFields, startOfLocalDay, weekdayMonday0, type LocalDate } from "../timezone";

/** The heatmap always looks at the last 28 local days, today included, so each weekday appears 4 times. */
export const ACTIVE_TIMES_DAYS = 28;

export interface ActiveTimesWindow {
  timeZone: string;
  /** First local day of the window, as YYYY-MM-DD. */
  firstDay: string;
  /** Last local day of the window (today), as YYYY-MM-DD. */
  lastDay: string;
  /** Instant the window starts (inclusive) and ends (exclusive). */
  start: Date;
  end: Date;
}

const pad = (n: number) => String(n).padStart(2, "0");
const day = (d: LocalDate) => `${d.year}-${pad(d.month)}-${pad(d.day)}`;

export function activeTimesWindow(now: Date, timeZone: string): ActiveTimesWindow {
  const today = localFields(now, timeZone);
  const first: LocalDate = { year: today.year, month: today.month, day: today.day - (ACTIVE_TIMES_DAYS - 1) };
  const next: LocalDate = { year: today.year, month: today.month, day: today.day + 1 };
  const normalize = (d: LocalDate): LocalDate => {
    const x = new Date(Date.UTC(d.year, d.month - 1, d.day));
    return { year: x.getUTCFullYear(), month: x.getUTCMonth() + 1, day: x.getUTCDate() };
  };
  return {
    timeZone,
    firstDay: day(normalize(first)),
    lastDay: day(today),
    start: startOfLocalDay(first, timeZone),
    end: startOfLocalDay(next, timeZone),
  };
}

/** Average active visitors for each weekday (0 = Monday) and hour (0-23) of the window. */
export interface ActiveTimes extends Pick<ActiveTimesWindow, "timeZone" | "firstDay" | "lastDay"> {
  /** cells[weekday][hour]. Null when no event was ever recorded in that weekday-hour. */
  cells: (number | null)[][];
  /** Largest cell value, 0 when there is no activity. */
  max: number;
}

/** One weekday-hour with its summed daily-unique visitors, as read from the store. */
export interface ActiveHourRow {
  /** 0 = Monday. */
  weekday: number;
  hour: number;
  /** Sum over the window's days of the unique visitors active in that hour of that day. */
  visitors: number;
}

/**
 * Turns summed rows into averages. Every day of the window counts, including days with no
 * activity and partial days, so each weekday-hour is divided by the number of times that
 * weekday occurs in the window (4 for 28 days). Averages are rounded to 1 decimal.
 */
export function toActiveTimes(window: ActiveTimesWindow, rows: readonly ActiveHourRow[]): ActiveTimes {
  const occurrences = ACTIVE_TIMES_DAYS / 7;
  const cells: (number | null)[][] = Array.from({ length: 7 }, () => Array<number | null>(24).fill(null));
  let max = 0;
  for (const r of rows) {
    if (r.weekday < 0 || r.weekday > 6 || r.hour < 0 || r.hour > 23 || r.visitors <= 0) continue;
    const avg = Math.round((r.visitors / occurrences) * 10) / 10;
    cells[r.weekday]![r.hour] = avg;
    max = Math.max(max, avg);
  }
  return { timeZone: window.timeZone, firstDay: window.firstDay, lastDay: window.lastDay, cells, max };
}

/** Weekday (0 = Monday) and hour of an instant in a zone. Shared by the memory adapter. */
export function localWeekdayHour(instant: Date, timeZone: string): { weekday: number; hour: number; date: string } {
  const f = localFields(instant, timeZone);
  return { weekday: weekdayMonday0(f), hour: f.hour, date: day(f) };
}

/** Shade 0-4 for a cell, relative to the busiest cell. 0 means no activity. */
export function heatLevel(value: number | null, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value === null || value <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((value / max) * 4))) as 1 | 2 | 3 | 4;
}
