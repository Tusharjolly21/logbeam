import { readPeriodRows, type Reader } from "../insights/load";
import type { DateRange } from "../range";
import type { RevenueStats } from "../revenue/types";
import { problemsReport, type ProblemStats } from "../stats/problems";
import { pickHighlights, sourcesToSplit, type Highlight, type HighlightInput, type TrafficDimension } from "./highlights";

/** Attribution rows read per period: enough to find the top buyer source and its count the period before. */
const BUYER_ROWS = 50;

export type HighlightStats = Reader & Pick<RevenueStats, "revenueSummary" | "attribution"> & ProblemStats;

export interface Highlights {
  items: Highlight[];
  /** Whether the period before was wholly counted, so changes could be looked for. */
  comparable: boolean;
  /** Visitors in the period and the one before. */
  visitors: { current: number; previous: number };
}

/**
 * Whether changes against `previous` can be trusted: LogBeam counted the whole of it. Pass the site's first visit,
 * not the day it was added (the script often goes in later). A period that starts before counting began would turn
 * every source into a "new" one and every number into a rise.
 */
export function isComparable(previous: DateRange, trackingSince: Date): boolean {
  return previous.end > previous.start && trackingSince.getTime() <= previous.start.getTime();
}

/** A part that is only a bonus (buyers, problems): when it cannot be read, the others still show. */
async function bonus<T>(what: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (e) {
    console.error(`highlights: ${what} query failed`, e);
    return null;
  }
}

/**
 * Reads what the highlights need (see highlights.ts) and picks them. The traffic rows are the dashboard's own
 * breakdowns, so the numbers in a sentence match the cards; pass a memoized store (memoizeReads) to share them with
 * "Why did it change?". A second round reads the landing pages of the sources that moved most.
 */
export async function loadHighlights(stats: HighlightStats, siteId: string, current: DateRange, previous: DateRange, trackingSince: Date): Promise<Highlights> {
  const comparable = isComparable(previous, trackingSince);
  const dimensions: TrafficDimension[] = ["source", "page", "country"];
  const [now, before, rows, buyers, problems] = await Promise.all([
    stats.summary(siteId, current),
    stats.summary(siteId, previous),
    comparable ? Promise.all(dimensions.map((d) => readPeriodRows(stats, siteId, current, previous, d))) : null,
    bonus("buyers", async () => {
      const { currency } = await stats.revenueSummary(siteId, current);
      if (!currency) return null;
      const [cur, prev] = await Promise.all([
        stats.attribution(siteId, current, "source", currency, BUYER_ROWS),
        comparable ? stats.attribution(siteId, previous, "source", currency, BUYER_ROWS) : null,
      ]);
      return { currency, current: cur, previous: prev };
    }),
    bonus("problems", async () => {
      const groups = await stats.problemGroups(siteId, current);
      return groups.length > 0 ? problemsReport(groups, 1) : null;
    }),
  ]);

  const input: HighlightInput = {
    visitors: { current: now.visitors, previous: before.visitors },
    comparable,
    breakdowns: rows ? Object.fromEntries(dimensions.map((d, i) => [d, rows[i]!])) : {},
    buyers,
    problems,
  };
  const split = sourcesToSplit(input);
  if (split.length > 0) {
    const pages = await Promise.all(
      split.map(async (source) => ({ source, rows: await readPeriodRows(stats, siteId, current, previous, "entry_page", [{ dimension: "source", op: "is", value: source }]) })),
    );
    input.sourcePages = pages;
  }
  return { items: pickHighlights(input), comparable, visitors: input.visitors };
}
