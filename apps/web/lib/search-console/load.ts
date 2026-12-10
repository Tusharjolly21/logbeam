import type { DateRange } from "../range";
import { formatLocalDate, localDate } from "../timezone";
import { AI_DATA_SINCE, buildSearchReport, totalsOf, type SearchReport, type SearchTotals } from "./report";
import type { SearchAnalytics, SearchDimension, SearchQuery, SearchResult, SearchScope } from "./types";

/** Rows read for each list. The page shows the top ones; more makes the "View all" lists useful later. */
export const LIST_ROWS = 250;

/** A LogBeam range as Google days: its first and last calendar day in the site's time zone. */
export function rangeDays(range: DateRange): { start: string; end: string } {
  return {
    start: formatLocalDate(localDate(range.start, range.timeZone)),
    end: formatLocalDate(localDate(new Date(range.end.getTime() - 1), range.timeZone)),
  };
}

const EMPTY: SearchResult = { rows: [], firstIncompleteDate: null };

/**
 * Asks Google for everything the Search report shows, in parallel: Google Search by day (both periods), its
 * searches, pages, countries and devices, and the same for AI Overviews and AI Mode where Google has them. A failing
 * AI query leaves the AI part out rather than the whole report.
 */
export async function loadSearchReport(source: SearchAnalytics, range: DateRange, previous: DateRange, onAiError: (e: unknown) => void = () => {}): Promise<SearchReport> {
  const days = rangeDays(range);
  const previousDays = rangeDays(previous);
  const ask = (scope: SearchScope, d: { start: string; end: string }, dimensions: SearchDimension[], rowLimit = LIST_ROWS): Promise<SearchResult> => {
    const start = scope === "generativeAi" && d.start < AI_DATA_SINCE ? AI_DATA_SINCE : d.start;
    if (start > d.end) return Promise.resolve(EMPTY);
    const q: SearchQuery = { startDate: start, endDate: d.end, dimensions, scope, rowLimit };
    return source.query(q);
  };
  const byDate = (scope: SearchScope, d: { start: string; end: string }) => ask(scope, d, ["date"], 1000);
  const wantsAi = days.end >= AI_DATA_SINCE;

  const [current, before, queries, pages, countries, devices, ai] = await Promise.all([
    byDate("overall", days),
    byDate("overall", previousDays),
    ask("overall", days, ["query"]),
    ask("overall", days, ["page"]),
    ask("overall", days, ["country"]),
    ask("overall", days, ["device"], 10),
    wantsAi
      ? Promise.all([byDate("generativeAi", days), byDate("generativeAi", previousDays), ask("generativeAi", days, ["page"])]).catch((e) => {
          onAiError(e);
          return null;
        })
      : Promise.resolve(null),
  ]);

  return buildSearchReport({
    days,
    previousDays,
    byDate: current.rows,
    previousByDate: before.rows,
    queries: queries.rows,
    pages: pages.rows,
    countries: countries.rows,
    devices: devices.rows,
    ai: ai ? { byDate: ai[0].rows, previousByDate: ai[1].rows, pages: ai[2].rows } : null,
    incompleteFrom: current.firstIncompleteDate,
  });
}

/** Google's AI answers in brief, for pages that show them beside other AI numbers. */
export interface GoogleAiSummary {
  /** Google days the figures cover. */
  days: { start: string; end: string };
  ai: SearchTotals;
  previousAi: SearchTotals;
  /** All of Google Search, AI answers included, for the share. */
  all: SearchTotals;
  /** The period starts before Google had AI numbers (2026-05-18). */
  partial: boolean;
}

/** A summary where Search Console is connected, or the step that is missing. Null summary: the period is before Google had AI numbers. */
export type GoogleAiState = { kind: "ready"; summary: GoogleAiSummary | null } | { kind: "not_connected" | "pick" | "broken" };

/**
 * Only what a summary needs: AI answers for both periods and Google Search as a whole, by day (three asks, shared
 * with the Search report through the answer cache). Null when the whole period is before Google had AI numbers.
 */
export async function loadGoogleAiSummary(source: SearchAnalytics, range: DateRange, previous: DateRange): Promise<GoogleAiSummary | null> {
  const days = rangeDays(range);
  if (days.end < AI_DATA_SINCE) return null;
  const previousDays = rangeDays(previous);
  const ask = (scope: SearchScope, d: { start: string; end: string }): Promise<SearchResult> => {
    const start = scope === "generativeAi" && d.start < AI_DATA_SINCE ? AI_DATA_SINCE : d.start;
    return start > d.end ? Promise.resolve(EMPTY) : source.query({ startDate: start, endDate: d.end, dimensions: ["date"], scope, rowLimit: 1000 });
  };
  const [ai, previousAi, all] = await Promise.all([ask("generativeAi", days), ask("generativeAi", previousDays), ask("overall", days)]);
  return { days, ai: totalsOf(ai.rows), previousAi: totalsOf(previousAi.rows), all: totalsOf(all.rows), partial: days.start < AI_DATA_SINCE };
}
