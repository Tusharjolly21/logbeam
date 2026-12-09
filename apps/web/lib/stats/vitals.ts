/**
 * Core Web Vitals over a period, from the `vitals` events the vitals add-on sends (one per page load).
 * Scores are the 75th percentile, like Google's: the value three quarters of page loads beat. These
 * functions are the reference the ClickHouse queries (clickhouse.ts) are checked against.
 */
import { VITAL_METRICS, type VitalMetric } from "@logbeam/shared";
import type { DateRange } from "../range";

export { VITAL_METRICS, type VitalMetric };

/** Google's thresholds: at or under the first is good, over the second is poor. */
export const VITAL_THRESHOLDS: Record<VitalMetric, readonly [good: number, poor: number]> = {
  lcp: [2500, 4000],
  inp: [200, 500],
  cls: [0.1, 0.25],
  fcp: [1800, 3000],
  ttfb: [800, 1800],
};

export type VitalRating = "good" | "needs" | "poor";

export const VITALS_DIMENSIONS = ["page", "device", "browser", "country"] as const;
export type VitalsDimension = (typeof VITALS_DIMENSIONS)[number];

export interface VitalScore {
  /** Page loads that measured this metric. */
  samples: number;
  /** 75th percentile, null without samples. */
  p75: number | null;
  good: number;
  needs: number;
  poor: number;
}

export interface VitalsRow extends VitalScore {
  key: string;
}

export interface VitalsPoint {
  t: string;
  p75: number | null;
  samples: number;
}

export interface VitalsStats {
  /** One score per metric, in VITAL_METRICS order. */
  vitalsSummary(siteId: string, range: DateRange): Promise<Record<VitalMetric, VitalScore>>;
  /** The metric's p75 per bucket (hours for one day, days otherwise), null where no page load measured it. */
  vitalsSeries(siteId: string, range: DateRange, metric: VitalMetric, now?: Date): Promise<VitalsPoint[]>;
  /** The metric per page, device, browser or country, most measured first. */
  vitalsBreakdown(siteId: string, range: DateRange, dimension: VitalsDimension, metric: VitalMetric, limit: number): Promise<VitalsRow[]>;
}

export function rate(metric: VitalMetric, value: number): VitalRating {
  const [good, poor] = VITAL_THRESHOLDS[metric];
  return value <= good ? "good" : value > poor ? "poor" : "needs";
}

/** Nearest rank below: the value at index floor(0.75 * (n - 1)) of the sorted values. */
export function p75(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(0.75 * (sorted.length - 1))]!;
}

export function score(metric: VitalMetric, values: readonly number[]): VitalScore {
  const s: VitalScore = { samples: values.length, p75: p75(values), good: 0, needs: 0, poor: 0 };
  for (const v of values) s[rate(metric, v)] += 1;
  return s;
}

/** ms as "180 ms" or "1.9 s"; CLS with two decimals. */
export function formatVital(metric: VitalMetric, value: number | null): string {
  if (value === null) return "–";
  if (metric === "cls") return value.toFixed(2);
  return value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)} s`;
}

/** `plain` is what the metric means to someone who has never heard of Web Vitals; `short` and `long` are Google's names. */
export const VITAL_NAMES: Record<VitalMetric, { plain: string; short: string; long: string; about: string }> = {
  lcp: { plain: "Page load", short: "LCP", long: "Largest Contentful Paint", about: "How long the main content takes to appear." },
  inp: { plain: "Click response", short: "INP", long: "Interaction to Next Paint", about: "How quickly the page responds to clicks, taps and keys." },
  cls: { plain: "Layout jumps", short: "CLS", long: "Cumulative Layout Shift", about: "How much the layout jumps while the page loads. Lower is better; under 0.1 is good." },
  fcp: { plain: "First paint", short: "FCP", long: "First Contentful Paint", about: "How long until the first text or image appears." },
  ttfb: { plain: "Server speed", short: "TTFB", long: "Time to First Byte", about: "How long the server takes to start answering." },
};

export const isVitalMetric = (v: string | undefined): v is VitalMetric => (VITAL_METRICS as readonly string[]).includes(v ?? "");
export const isVitalsDimension = (v: string | undefined): v is VitalsDimension => (VITALS_DIMENSIONS as readonly string[]).includes(v ?? "");
