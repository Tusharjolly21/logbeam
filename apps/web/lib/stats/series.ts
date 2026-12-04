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
