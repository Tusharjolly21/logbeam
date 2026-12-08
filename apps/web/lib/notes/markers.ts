import { localDayKey } from "../timezone";
import type { Point } from "../stats/types";
import type { ChartNote } from "./types";

export interface NoteMarker {
  /** Index in the series of the bucket the notes belong to. */
  index: number;
  notes: ChartNote[];
}

/**
 * Places notes on the chart: each lands on the first bucket of its day in the site's time zone, so on
 * an hourly chart it sits at midnight. Notes for days outside the series are left out. Markers are ordered by position.
 */
export function noteMarkers(series: readonly Point[], notes: readonly ChartNote[], timeZone = "UTC"): NoteMarker[] {
  const firstOfDay = new Map<string, number>();
  series.forEach((p, i) => {
    const day = localDayKey(p.t, timeZone);
    if (!firstOfDay.has(day)) firstOfDay.set(day, i);
  });
  const byIndex = new Map<number, ChartNote[]>();
  for (const n of notes) {
    const index = firstOfDay.get(n.day);
    if (index === undefined) continue;
    byIndex.set(index, [...(byIndex.get(index) ?? []), n]);
  }
  return [...byIndex].sort(([a], [b]) => a - b).map(([index, list]) => ({ index, notes: list }));
}
