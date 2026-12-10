import type { DateRange } from "../range";
import type { Dimension } from "../stats/dimensions";
import type { Filter } from "../stats/filters";
import type { Row, StatsSource } from "../stats/types";
import { EXPLAIN_DIMENSIONS, explainChange, type ExplainDimension, type Explanation, type PeriodRows } from "./explain";

/** Rows read per breakdown. Values below the cut are small enough not to explain a change on their own. */
export const EXPLAIN_LIMIT = 100;

export type Reader = Pick<StatsSource, "summary" | "breakdown">;

/** One breakdown in both periods, with whether either list was cut at EXPLAIN_LIMIT. */
export async function readPeriodRows(stats: Reader, siteId: string, current: DateRange, previous: DateRange, dimension: Dimension, filters: readonly Filter[] = []): Promise<PeriodRows> {
  // One extra row says whether the list was cut.
  const [c, p] = await Promise.all([stats.breakdown(siteId, current, dimension, EXPLAIN_LIMIT + 1, filters), stats.breakdown(siteId, previous, dimension, EXPLAIN_LIMIT + 1, filters)]);
  const cut = (rows: Row[]) => rows.slice(0, EXPLAIN_LIMIT);
  return { current: cut(c), previous: cut(p), currentTruncated: c.length > EXPLAIN_LIMIT, previousTruncated: p.length > EXPLAIN_LIMIT };
}

/**
 * Explains how visitors in `current` differ from `previous` (see explain.ts). Reads the same summary and
 * breakdowns the dashboard shows, so the numbers in the sentence match the cards. When a source leads the
 * change, a second round reads that source's entry pages to say where its visitors landed.
 */
export async function loadExplanation(stats: Reader, siteId: string, current: DateRange, previous: DateRange, filters: readonly Filter[] = []): Promise<Explanation> {
  const [now, before, ...rows] = await Promise.all([
    stats.summary(siteId, current, filters),
    stats.summary(siteId, previous, filters),
    ...EXPLAIN_DIMENSIONS.map((d) => readPeriodRows(stats, siteId, current, previous, d, filters)),
  ]);
  const breakdowns: Partial<Record<ExplainDimension, PeriodRows>> = {};
  EXPLAIN_DIMENSIONS.forEach((d, i) => (breakdowns[d] = rows[i]));
  const input = { current: now.visitors, previous: before.visitors, breakdowns };
  const first = explainChange(input);

  const lead = first.drivers.find((d) => d.dimension === "source");
  if (!lead) return first;
  const bySource: Filter[] = [...filters, { dimension: "source", value: lead.key }];
  const landing = await readPeriodRows(stats, siteId, current, previous, "entry_page", bySource);
  return explainChange({ ...input, landing: { source: lead.key, rows: landing } });
}
