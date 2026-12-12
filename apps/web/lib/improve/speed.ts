import type { VitalsRow } from "../stats/vitals";
import { SPEED_METRICS, type SpeedMetric, type Tip } from "./types";

/**
 * Slow pages, from the vitals add-on. Counted with Google's own "poor" line for each metric (vitals.ts
 * VITAL_THRESHOLDS): a tip says how many page loads were over it, an exact count rather than an estimate.
 */

/** A page needs this many measured loads of a metric... */
export const MIN_SPEED_SAMPLES = 20;
/** ...at least this many of them poor... */
export const MIN_POOR = 10;
/** ...and at least this share poor. Google calls a page poor when its 75th percentile is: a quarter of loads or more. */
export const MIN_POOR_SHARE = 0.25;

/** One tip per page, about the metric with the largest share of poor loads (earlier metric on a tie). */
export function speedTips(speed: Record<SpeedMetric, readonly VitalsRow[]> | null): Tip[] {
  if (!speed) return [];
  const worst = new Map<string, Extract<Tip, { kind: "slow_page" }>>();
  for (const metric of SPEED_METRICS) {
    for (const row of speed[metric]) {
      if (row.key === "" || row.samples < MIN_SPEED_SAMPLES || row.poor < MIN_POOR || row.poor / row.samples < MIN_POOR_SHARE) continue;
      const tip = { kind: "slow_page" as const, path: row.key, metric, samples: row.samples, poor: row.poor, impact: row.poor };
      const seen = worst.get(row.key);
      if (!seen || tip.poor / tip.samples > seen.poor / seen.samples) worst.set(row.key, tip);
    }
  }
  return [...worst.values()];
}
