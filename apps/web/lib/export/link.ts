import { hrefWith, type SearchParams } from "../dashboard/href";
import { isFilterParam } from "../stats/filters";

/** The export download for the page's range and filters; panel tabs and drawers do not change it. */
export function exportHref(siteId: string, query: SearchParams): string {
  const picked: SearchParams = {};
  for (const [k, v] of Object.entries(query)) if (v !== undefined && (k === "range" || k === "from" || k === "to" || isFilterParam(k))) picked[k] = v;
  return hrefWith(`/api/sites/${encodeURIComponent(siteId)}/export`, picked, {});
}
