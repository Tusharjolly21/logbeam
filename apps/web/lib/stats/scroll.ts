/**
 * Scroll depth per page, from the `scroll` events the scroll add-on sends (one per page view: the
 * deepest point reached, a whole percent). The reference the ClickHouse query is checked against.
 */
import type { DateRange } from "../range";

/** Page views that got this far count as having read the page. */
export const DEEP_SCROLL = 75;

export interface ScrollRow {
  key: string;
  /** Page views measured. */
  views: number;
  /** Sum of their depths, so averages add up exactly across stores. */
  total: number;
  /** Page views that reached DEEP_SCROLL. */
  deep: number;
}

export interface ScrollReport {
  all: Omit<ScrollRow, "key">;
  /** Pages, most measured first. */
  rows: ScrollRow[];
}

export interface ScrollStats {
  scrollDepth(siteId: string, range: DateRange, limit: number): Promise<ScrollReport>;
}

/** Average depth in whole percent, null without views. */
export const averageDepth = (r: { views: number; total: number }): number | null => (r.views ? Math.round(r.total / r.views) : null);

export function scrollReport(pages: readonly { path: string; depth: number }[], limit: number): ScrollReport {
  const rows = new Map<string, ScrollRow>();
  const all = { views: 0, total: 0, deep: 0 };
  for (const { path, depth } of pages) {
    const r = rows.get(path) ?? { key: path, views: 0, total: 0, deep: 0 };
    for (const target of [r, all]) {
      target.views += 1;
      target.total += depth;
      if (depth >= DEEP_SCROLL) target.deep += 1;
    }
    rows.set(path, r);
  }
  const sorted = [...rows.values()].sort((a, b) => b.views - a.views || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { all, rows: sorted.slice(0, limit) };
}
