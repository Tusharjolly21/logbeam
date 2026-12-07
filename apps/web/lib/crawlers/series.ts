import { buckets, type DateRange } from "../range";
import { PURPOSES, type CrawlerPoint, type Purpose } from "./types";

export const emptyCounts = (): Record<Purpose, number> => ({ fetch: 0, indexing: 0, training: 0, general: 0 });

/** One point per bucket that has started by `now`, zero where the store returned nothing. */
export function fillCrawlerSeries(range: DateRange, found: readonly { t: string; purpose: string; requests: number }[], now: Date = new Date()): CrawlerPoint[] {
  const points = new Map<string, CrawlerPoint>();
  for (const b of buckets(range, now)) points.set(b.toISOString(), { t: b.toISOString(), counts: emptyCounts() });
  for (const f of found) {
    const p = points.get(new Date(f.t).toISOString());
    if (p && (PURPOSES as readonly string[]).includes(f.purpose)) p.counts[f.purpose as Purpose] += f.requests;
  }
  return [...points.values()];
}
