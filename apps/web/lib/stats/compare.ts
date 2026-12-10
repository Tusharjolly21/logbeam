import type { SearchParams } from "../dashboard/href";
import { percentChange } from "../format";
import { previousRange, type DateRange } from "../range";
import type { Dimension } from "./dimensions";
import type { Filter } from "./filters";
import type { Point, Row, StatsSource } from "./types";

/**
 * "Compare with the previous period": the overview draws last period's line behind this one and
 * marks every report row as up, down or new. Turned on by `?compare=previous`.
 */
export const COMPARE_PARAM = "compare";
export type CompareMode = "previous";

export function parseCompare(query: SearchParams): CompareMode | null {
  return query[COMPARE_PARAM] === "previous" ? "previous" : null;
}

/** How one report row moved against the previous period. */
export type RowChange =
  /** Not in the previous period at all. */
  | { kind: "new" }
  /** Percent change of visitors, rounded; 0 means flat. */
  | { kind: "change"; percent: number };

/**
 * Rows of the previous period read per dimension. Far more than a card shows, so a row that is
 * missing from them really was absent (or too small to matter) rather than just below the cut.
 */
export const PREVIOUS_ROWS = 200;

export interface Comparison {
  /** The previous period's points up to the same elapsed time; `alignSeries` pairs them with the current ones. */
  series: Point[];
  /** The previous period's rows per dimension, as read (up to PREVIOUS_ROWS). */
  breakdowns: Partial<Record<Dimension, Row[]>>;
  /** The previous period, for labels ("Nov 3 – Nov 9"). */
  range: DateRange;
}

/** Reads what the overview needs to compare with the previous period. */
export async function loadComparison(
  stats: StatsSource,
  siteId: string,
  range: DateRange,
  dimensions: readonly Dimension[],
  now: Date = new Date(),
  filters: readonly Filter[] = [],
): Promise<Comparison> {
  const before = previousRange(range, now);
  const unique = [...new Set(dimensions)];
  const [series, ...rows] = await Promise.all([
    stats.series(siteId, before, now, filters),
    ...unique.map((d) => stats.breakdown(siteId, before, d, PREVIOUS_ROWS, filters)),
  ]);
  const breakdowns: Partial<Record<Dimension, Row[]>> = {};
  unique.forEach((d, i) => (breakdowns[d] = rows[i]));
  return { series, breakdowns, range: before };
}

/**
 * Lines the previous series up with the current one, bucket by bucket: point i of the result is the
 * previous period's point i, or null where it has none (a period with a different number of days).
 */
export function alignSeries(current: readonly Point[], previous: readonly Point[]): (Point | null)[] {
  return current.map((_, i) => previous[i] ?? null);
}

/**
 * The change of each current row's visitors against the previous period, by row key. A key missing
 * from the previous rows is "new" only when those rows were complete (fewer than were asked for);
 * otherwise it may just have ranked lower, and the row gets no mark.
 */
export function rowChanges(current: readonly Row[], previous: readonly Row[] | undefined, asked = PREVIOUS_ROWS): Map<string, RowChange> {
  const out = new Map<string, RowChange>();
  if (!previous) return out;
  const before = new Map(previous.map((r) => [r.key, r.visitors]));
  const complete = previous.length < asked;
  for (const r of current) {
    const was = before.get(r.key);
    if (was === undefined || was === 0) {
      if (complete && r.visitors > 0) out.set(r.key, { kind: "new" });
      continue;
    }
    out.set(r.key, { kind: "change", percent: percentChange(r.visitors, was) ?? 0 });
  }
  return out;
}

/** The words for a row's change, for its tooltip and screen readers. */
export function rowChangeText(change: RowChange): string {
  if (change.kind === "new") return "New: no visitors from it in the previous period";
  if (change.percent === 0) return "Same as the previous period";
  return `${change.percent > 0 ? "Up" : "Down"} ${Math.abs(change.percent)}% on the previous period`;
}
