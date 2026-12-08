import { buckets, type DateRange } from "../range";
import type { Point } from "./types";

/** Adds zero points for buckets with no events, in bucket order. */
export function fillSeries(range: DateRange, points: Point[], now: Date = new Date()): Point[] {
  const byT = new Map(points.map((p) => [new Date(p.t).toISOString(), p]));
  return buckets(range, now).map((b) => {
    const t = b.toISOString();
    const p = byT.get(t);
    return { t, pageviews: p?.pageviews ?? 0, visitors: p?.visitors ?? 0 };
  });
}

/** Event counts per bucket, with zeros for empty buckets. Same buckets as `fillSeries`. */
export function fillEventSeries(range: DateRange, points: readonly { t: string; events: number }[], now: Date = new Date()): { t: string; events: number }[] {
  const byT = new Map(points.map((p) => [new Date(p.t).toISOString(), p.events]));
  return buckets(range, now).map((b) => ({ t: b.toISOString(), events: byT.get(b.toISOString()) ?? 0 }));
}

/** Goal visitors and conversions per bucket, with zeros for empty buckets. Same buckets as `fillSeries`. */
export function fillGoalSeries(
  range: DateRange,
  points: readonly { t: string; visitors: number; conversions: number }[],
  now: Date = new Date(),
): { t: string; visitors: number; conversions: number }[] {
  const byT = new Map(points.map((p) => [new Date(p.t).toISOString(), p]));
  return buckets(range, now).map((b) => {
    const p = byT.get(b.toISOString());
    return { t: b.toISOString(), visitors: p?.visitors ?? 0, conversions: p?.conversions ?? 0 };
  });
}

/** A vitals p75 per bucket, null for empty buckets. Same buckets as `fillSeries`. */
export function fillVitalsSeries(range: DateRange, points: readonly { t: string; p75: number | null; samples: number }[], now: Date = new Date()): { t: string; p75: number | null; samples: number }[] {
  const byT = new Map(points.map((p) => [new Date(p.t).toISOString(), p]));
  return buckets(range, now).map((b) => {
    const p = byT.get(b.toISOString());
    return { t: b.toISOString(), p75: p?.p75 ?? null, samples: p?.samples ?? 0 };
  });
}
