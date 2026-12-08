import { hrefWith, type SearchParams } from "../dashboard/href";
import { FILTER_PARAMS, filterPatch, isFilterParam, parseFilters, type Filter } from "../stats/filters";
import { MAX_SEGMENT_NAME, type NewSegment } from "./types";

/** Filters as a query string with sorted keys, e.g. "fc_page=%2Fblog&fn_country=IN": how a segment stores them. */
export function filtersToQuery(filters: readonly Filter[]): string {
  const entries = Object.entries(Object.assign({}, ...filters.map(filterPatch)) as Record<string, string>);
  return new URLSearchParams(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))).toString();
}

/** Filters read back from a stored query string, with the same rules as a page URL (unknown parts are dropped). */
export function queryToFilters(query: string): Filter[] {
  return parseFilters(Object.fromEntries(new URLSearchParams(query)));
}

/** Whether two lists are the same filters, in any order. */
export const sameFilters = (a: readonly Filter[], b: readonly Filter[]) => a.length === b.length && filtersToQuery(a) === filtersToQuery(b);

/** Link to the report with exactly these filters: the page's own filters are replaced, everything else is kept. */
export function withFiltersHref(basePath: string, params: SearchParams, filters: readonly Filter[]): string {
  const cleared = Object.fromEntries([...FILTER_PARAMS, ...Object.keys(params).filter(isFilterParam)].map((p) => [p, null]));
  return hrefWith(basePath, params, {
    ...cleared,
    ...Object.assign({}, ...filters.map(filterPatch)),
  });
}

export const SEGMENT_LIMIT_ERROR = "This site has as many segments as it can hold. Delete one first.";
export const SEGMENT_NAME_TAKEN_ERROR = "A segment with that name already exists.";

/** Checks the Save segment form: a name of 1 to 60 characters (spaces tidied) and at least one filter. */
export function parseSegmentInput(input: { name: unknown; filters: unknown }): { ok: true; value: NewSegment } | { ok: false; error: string } {
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name === "") return { ok: false, error: "Give the segment a name." };
  if (name.length > MAX_SEGMENT_NAME)
    return {
      ok: false,
      error: `Use at most ${MAX_SEGMENT_NAME} characters for the name.`,
    };
  const filters = typeof input.filters === "string" ? queryToFilters(input.filters) : [];
  if (filters.length === 0)
    return {
      ok: false,
      error: "Add a filter first, then save it as a segment.",
    };
  return { ok: true, value: { name, filters } };
}
