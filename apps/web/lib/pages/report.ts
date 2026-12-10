import { percentChange } from "../format";
import { pathPatternToRegex } from "../goals/pattern";
import type { Goal, GoalMatcher } from "../goals/types";
import { previousRange, type DateRange } from "../range";
import type { Filter } from "../stats/filters";
import type { PageFlow, PagePurchases } from "../stats/page-flow";
import { loadPageLandingMoney, type LandingMoney } from "../revenue/landing";
import type { ScrollRow } from "../stats/scroll";
import type { AnalyticsStore, Point, Row, Summary } from "../stats/types";

/** Rows each list on a page report shows. */
export const PAGE_REPORT_LIMIT = 10;

/** What the "where they came from" card groups visits by. */
export type SourceView = "source" | "channel";
export const SOURCE_VIEWS: readonly SourceView[] = ["source", "channel"];
export const SOURCE_VIEW_PARAM = "by";

export function parseSourceView(value: string | undefined): SourceView {
  return value === "channel" ? "channel" : "source";
}

export interface PageGoalRow {
  goal: Goal;
  /** Visits that reached the goal at or after their first view of the page that day. */
  reached: number;
  /** Out of the visits that saw the page, 0..1; null without any. */
  rate: number | null;
}

export interface PageReport {
  path: string;
  /** The page's views and its visitors (daily unique), now and in the previous period of the same length. */
  summary: Summary;
  previous: Summary;
  series: Point[];
  flow: PageFlow;
  previousFlow: PageFlow;
  /** Visits that saw the page, by the source (or channel) of their first page view. */
  sources: Row[];
  /** Views of the page, by the country and device they came from. */
  countries: Row[];
  devices: Row[];
  /** Null when the scroll add-on measured none of the page's views in the period. */
  scroll: Omit<ScrollRow, "key"> | null;
  /** The site's goals, most reached first, leaving out page goals this page completes by itself. */
  goals: PageGoalRow[];
  /** Null when nothing was bought on the site in the period (so there is no currency to count in). */
  purchases: (PagePurchases & { currency: string }) | null;
  /** Money made by people whose first page view was this page (see LandingMoney); null with no sales in the period. */
  landing: LandingMoney | null;
}

/** Whether viewing `path` completes the goal by itself (a page goal matching it): every visit reaches it, so the report leaves it out. */
export function completedByPage(goal: GoalMatcher, path: string): boolean {
  return goal.kind === "page" && new RegExp(pathPatternToRegex(goal.match)).test(path);
}

/** Share of `total`, null without a total. */
export const shareOf = (part: number, total: number): number | null => (total > 0 ? part / total : null);

/** Change of a share in percent of the old share, like the other figures; null when either is unknown. */
export function shareChange(now: number | null, before: number | null): number | null {
  return now === null || before === null ? null : percentChange(now, before);
}

/**
 * Everything one page's report shows. Views, visitors, the chart and the breakdowns are the overview's own
 * numbers with "Page is <path>" applied (filters.ts), so they match what filtering the overview shows; the rest
 * comes from PageStats. Revenue counts in the period's main currency, like the Revenue page.
 */
export async function loadPageReport(
  store: AnalyticsStore,
  siteId: string,
  range: DateRange,
  path: string,
  { goals: allGoals = [], sourceView = "source", now = new Date() }: { goals?: readonly Goal[]; sourceView?: SourceView; now?: Date } = {},
): Promise<PageReport> {
  const page: Filter[] = [{ dimension: "page", value: path }];
  const goals = allGoals.filter((g) => !completedByPage(g, path));
  const before = previousRange(range, now);
  const [summary, previous, series, flow, previousFlow, sources, countries, devices, scroll, reached, revenue] = await Promise.all([
    store.summary(siteId, range, page),
    store.summary(siteId, before, page),
    store.series(siteId, range, now, page),
    store.pageFlow(siteId, range, path, PAGE_REPORT_LIMIT),
    // Only its totals are compared, so it needs no rows.
    store.pageFlow(siteId, before, path, 0),
    store.breakdown(siteId, range, sourceView, PAGE_REPORT_LIMIT, page),
    store.breakdown(siteId, range, "country", PAGE_REPORT_LIMIT, page),
    store.breakdown(siteId, range, "device", PAGE_REPORT_LIMIT, page),
    store.pageScroll(siteId, range, path),
    goals.length ? store.pageGoals(siteId, range, path, goals) : null,
    store.revenueSummary(siteId, range),
  ]);
  const currency = revenue.currency;
  const [bought, landing] = currency
    ? await Promise.all([store.pagePurchases(siteId, range, path, currency), loadPageLandingMoney(store, siteId, range, path, currency)])
    : [null, null];
  const purchases = bought ? { ...bought, currency } : null;
  const visits = reached?.visits ?? 0;
  const goalRows = goals
    .map((goal, i) => ({ goal, reached: reached?.reached[i] ?? 0, rate: shareOf(reached?.reached[i] ?? 0, visits) }))
    .sort((a, b) => b.reached - a.reached || a.goal.name.localeCompare(b.goal.name));
  return {
    path,
    summary,
    previous,
    series,
    flow,
    previousFlow,
    sources,
    countries,
    devices,
    scroll: scroll.views > 0 ? scroll : null,
    goals: goalRows,
    purchases,
    landing,
  };
}
