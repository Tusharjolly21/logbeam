/**
 * Month grids and range picking for the custom date range calendar, kept free of React so it can be tested
 * alone. Days are "YYYY-MM-DD" strings, which sort in calendar order.
 */

export interface CalendarDay {
  /** "2026-12-04". */
  iso: string;
  day: number;
  /** False for the days of the months before and after that fill the first and last week. */
  inMonth: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** The weeks of a month, Monday first, each seven days long, with neighbouring days filling the edges. */
export function monthGrid(year: number, month: number): CalendarDay[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeks: CalendarDay[][] = [];
  const total = Math.ceil((lead + days) / 7) * 7;
  for (let i = 0; i < total; i++) {
    const d = new Date(Date.UTC(year, month - 1, 1 - lead + i));
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1]!.push({ iso: isoOf(d), day: d.getUTCDate(), inMonth: d.getUTCMonth() === month - 1 });
  }
  return weeks;
}

/** The month after (+1) or before (-1) a "YYYY-MM-DD" day's month, as { year, month }. */
export function shiftMonth(year: number, month: number, by: number): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month - 1 + by, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

export interface Picking {
  from: string;
  /** Null while the second day is still to be picked. */
  to: string | null;
}

/**
 * One click on `day`: the first click starts a new range, the second ends it. A second click before the start
 * moves the start there instead, the way Plausible's and most booking calendars behave.
 */
export function pickDay(state: Picking, day: string): Picking {
  if (state.to !== null) return { from: day, to: null };
  if (day < state.from) return { from: day, to: null };
  return { from: state.from, to: day };
}

/** Whether `day` lies inside the range being picked; while only the start is set, up to the hovered day. */
export function inPicked(state: Picking, day: string, hover: string | null): boolean {
  const end = state.to ?? (hover && hover >= state.from ? hover : state.from);
  return day >= state.from && day <= end;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = MONTHS.map((m) => m.slice(0, 3));

export const monthTitle = (year: number, month: number) => `${MONTHS[month - 1]} ${year}`;

/** "Dec 4", or "Dec 4, 2025" when `withYear`. */
export function shortDay(iso: string, withYear = false): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${SHORT[m! - 1]} ${d}${withYear ? `, ${y}` : ""}`;
}

/** "Dec 1 – Dec 10" (a year only when the two differ), one day alone, or "Dec 1 – …" while picking. */
export function pickedLabel(state: Picking): string {
  if (state.to === null) return `${shortDay(state.from)} – …`;
  if (state.to === state.from) return shortDay(state.from, false);
  const years = state.from.slice(0, 4) !== state.to.slice(0, 4);
  return `${shortDay(state.from, years)} – ${shortDay(state.to, years)}`;
}
