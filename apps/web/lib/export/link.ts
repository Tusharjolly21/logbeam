import { hrefWith, type SearchParams } from "../dashboard/href";
import { FILTER_PARAMS } from "../stats/filters";

/** The export download for the page's range and filters; panel tabs and drawers do not change it. */
export function exportHref(siteId: string, query: SearchParams): string {
  const keep = ["range", "from", "to", ...FILTER_PARAMS];
  const picked: SearchParams = {};
  for (const k of keep) if (query[k] !== undefined) picked[k] = query[k];
  return hrefWith(`/api/sites/${encodeURIComponent(siteId)}/export`, picked, {});
}
