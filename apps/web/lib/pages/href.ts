import { hrefWith, type SearchParams } from "../dashboard/href";
import { BACK_PARAM, type BackPage } from "../dashboard/back";

/** Query parameter naming the page a page report is about, e.g. `?path=%2Fpricing`. */
export const PATH_PARAM = "path";

/** Longest path a page report accepts, so a URL can't carry an unbounded query value. */
export const MAX_PAGE_PATH = 2048;

/** The page a report's `?path=` names, or null when it names none a page view could have (paths start with "/"). */
export function parsePagePath(query: SearchParams): string | null {
  const path = query[PATH_PARAM];
  if (!path || !path.startsWith("/") || path.length > MAX_PAGE_PATH) return null;
  return path;
}

/**
 * Link to one page's report, keeping the date range (only: the report is about the whole site's visits to the
 * page, so the overview's filters don't carry over). `back` names where its back link returns to.
 */
export function pageReportHref(siteId: string, path: string, query: SearchParams, back?: BackPage): string {
  return hrefWith(`/dashboard/${siteId}/pages`, { range: query.range, from: query.from, to: query.to }, { [PATH_PARAM]: path, [BACK_PARAM]: back });
}
