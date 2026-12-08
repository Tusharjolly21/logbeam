import { ATTRIBUTION, DIMENSIONS, type Dimension } from "./dimensions";

/**
 * Report filters ("Source is google.com", "Country is IN"). Several filters on different
 * dimensions all have to hold.
 *
 * A filter first picks visits (a visitor's page views on one day in the site's time zone, the same unit the
 * breakdowns use):
 * - an entry dimension (source, UTM tags, entry page) keeps visits whose first page view has the value;
 * - exit_page keeps visits whose last page view has it;
 * - an event dimension (page, hostname, device, browser, os, country) keeps visits with at
 *   least one page view that has it.
 * Event-dimension filters then also narrow the page views themselves, so with "Page is /pricing"
 * the page view count is views of /pricing, while Sources shows where those visits came from
 * and bounce rate is over those whole visits.
 *
 * `ai_source` is not a filter of its own: an AI assistant row filters by its source host.
 */
export type FilterDimension = Exclude<Dimension, "ai_source">;

export const FILTER_DIMENSIONS = DIMENSIONS.filter((d): d is FilterDimension => d !== "ai_source");

export interface Filter {
  dimension: FilterDimension;
  /** "" means none / unknown (direct traffic, no UTM tag...). */
  value: string;
}

/** Query parameter of a filter, e.g. `f_source`. */
export const filterParam = (dimension: FilterDimension) => `f_${dimension}`;

/** URL form of the empty value, since an empty query parameter is dropped from links. */
export const NONE = "(none)";

const MAX_VALUE = 512;

export function isFilterDimension(value: unknown): value is FilterDimension {
  return typeof value === "string" && (FILTER_DIMENSIONS as readonly string[]).includes(value);
}

/** The filter a breakdown row stands for. AI assistant rows filter by source. */
export function filterFor(dimension: Dimension, value: string): Filter {
  return { dimension: dimension === "ai_source" ? "source" : dimension, value };
}

/** Filters from the page's query, in DIMENSIONS order. Unknown or overlong values are ignored. */
export function parseFilters(query: Record<string, string | undefined>): Filter[] {
  const out: Filter[] = [];
  for (const dimension of FILTER_DIMENSIONS) {
    const raw = query[filterParam(dimension)];
    if (raw === undefined || raw === "" || raw.length > MAX_VALUE) continue;
    out.push({ dimension, value: raw === NONE ? "" : raw });
  }
  return out;
}

/** Query parameter value for a filter value. */
export const filterValueParam = (value: string) => (value === "" ? NONE : value);

/** Whether this filter also narrows page views, not only visits. */
export const narrowsViews = (f: Filter) => ATTRIBUTION[f.dimension] === "event";
