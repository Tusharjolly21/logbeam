import { ACTIVE_WINDOW_MINUTES, HISTORY_MINUTES, type MinuteBucket } from "./types";

const MINUTE = 60_000;

export interface RealtimeWindow {
  /** Start of the "active now" window. */
  activeSince: Date;
  /** Start of the first minute bucket; also the oldest event the feed shows. */
  historySince: Date;
  /** First minute bucket start, as a number for bucketing. */
  firstMinute: number;
}

export function realtimeWindow(now: Date): RealtimeWindow {
  const t = now.getTime();
  const currentMinute = t - (t % MINUTE);
  const firstMinute = currentMinute - (HISTORY_MINUTES - 1) * MINUTE;
  return { activeSince: new Date(t - ACTIVE_WINDOW_MINUTES * MINUTE), historySince: new Date(firstMinute), firstMinute };
}

/** Puts sparse minute rows on a dense HISTORY_MINUTES grid, zero-filling gaps and dropping rows outside it. */
export function fillMinutes(now: Date, rows: MinuteBucket[]): MinuteBucket[] {
  const { firstMinute } = realtimeWindow(now);
  const byTime = new Map(rows.map((r) => [Date.parse(r.t), r]));
  return Array.from({ length: HISTORY_MINUTES }, (_, i) => {
    const t = firstMinute + i * MINUTE;
    const r = byTime.get(t);
    return { t: new Date(t).toISOString(), visitors: r?.visitors ?? 0, pageviews: r?.pageviews ?? 0 };
  });
}

/** Visitor ids are hashes; eight characters are enough to tell visitors apart on screen. */
export const visitorLabel = (visitorId: string) => visitorId.slice(0, 8);

export function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(1, Math.floor(value)));
}
