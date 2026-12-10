import { localDayKey } from "../timezone";
import { bucketEnd, type Interval } from "../range";
import type { Point } from "../stats/types";
import type { ChartNote } from "./types";

export interface NoteMarker {
  /** Index in the series of the bucket the notes belong to. */
  index: number;
  notes: ChartNote[];
}

/**
 * Places notes on the chart: each lands on the first bucket of its day in the site's time zone, so on an hourly
 * chart it sits at midnight. On a week or month chart it lands on the week or month that holds its day. Notes for
 * days outside the series are left out. Markers are ordered by position.
 */
export function noteMarkers(series: readonly Point[], notes: readonly ChartNote[], timeZone = "UTC", interval: Interval = "day"): NoteMarker[] {
  const days = series.map((p) => localDayKey(p.t, timeZone));
  const last = series.at(-1);
  // The last local day the series covers: the day before its last bucket ends.
  const lastDay = last ? localDayKey(new Date(bucketEnd(Date.parse(last.t), interval, timeZone) - 1).toISOString(), timeZone) : "";
  const indexOf = (day: string): number | undefined => {
    if (interval === "week" || interval === "month") {
      // Buckets are in order: the last one starting on or before the day holds it, if the day is not past the series.
      let i = days.length - 1;
      while (i >= 0 && days[i]! > day) i--;
      return i < 0 || day > lastDay ? undefined : i;
    }
    const i = days.indexOf(day);
    return i < 0 ? undefined : i;
  };
  const byIndex = new Map<number, ChartNote[]>();
  for (const n of notes) {
    const index = indexOf(n.day);
    if (index === undefined) continue;
    byIndex.set(index, [...(byIndex.get(index) ?? []), n]);
  }
  return [...byIndex].sort(([a], [b]) => a - b).map(([index, list]) => ({ index, notes: list }));
}
