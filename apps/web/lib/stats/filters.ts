import { ATTRIBUTION, DIMENSIONS, type Dimension } from "./dimensions";

/**
 * Report filters ("Source is google.com", "Country is not IN", "Page contains /blog"). Several
 * filters all have to hold, also several on one dimension (one per operator).
 *
 * Operators: `is`, `is_not`, `contains` and `not_contains`. The contains operators ignore case.
 *
 * A filter first picks visits (a visitor's page views on one day in the site's time zone, the same unit the
 * breakdowns use):
 * - an entry dimension (source, UTM tags, entry page) keeps visits whose first page view has the value;
 * - exit_page keeps visits whose last page view has it;
 * - an event dimension (page, hostname, device, browser, os, country) keeps visits with at
 *   least one page view that has it.
 * Event-dimension filters then also narrow the page views themselves, so with "Page is /pricing"
 * the page view count is views of /pricing, while Sources shows where those visits came from
 * and bounce rate is over those whole visits. Every operator follows the same rule: "Page is not
 * /pricing" keeps the visits with a page view other than /pricing, and counts those views.
 *
 * `ai_source` is not a filter of its own: an AI assistant row filters by its source host.
 */
export type FilterDimension = Exclude<Dimension, "ai_source">;

export const FILTER_DIMENSIONS = DIMENSIONS.filter((d): d is FilterDimension => d !== "ai_source");

export const FILTER_OPS = ["is", "is_not", "contains", "not_contains"] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

export interface Filter {
  dimension: FilterDimension;
  /** How the value is compared. Default `is`. */
  op?: FilterOp;
  /** "" means none / unknown (direct traffic, no UTM tag...). Never empty for the contains operators. */
  value: string;
}

const PARAM_PREFIX: Record<FilterOp, string> = { is: "f_", is_not: "fn_", contains: "fc_", not_contains: "fnc_" };

/** Most filters one report takes, to keep its queries bounded. */
export const MAX_FILTERS = 20;

/** Query parameter of a filter, e.g. `f_source`, `fn_country` (is not), `fc_page` (contains), `fnc_page` (does not contain). */
export const filterParam = (dimension: FilterDimension, op: FilterOp = "is") => `${PARAM_PREFIX[op]}${dimension}`;

/** Query parameter of this filter; also the name its value is bound as in SQL. */
export const filterKey = (f: Filter) => filterParam(f.dimension, f.op);

/** Every filter query parameter, for links that keep the page's filters. */
export const FILTER_PARAMS: readonly string[] = FILTER_DIMENSIONS.flatMap((d) => FILTER_OPS.map((op) => filterParam(d, op)));

export const isContains = (op: FilterOp | undefined) => op === "contains" || op === "not_contains";
export const isNegated = (op: FilterOp | undefined) => op === "is_not" || op === "not_contains";

/** URL form of the empty value, since an empty query parameter is dropped from links. */
export const NONE = "(none)";

const MAX_VALUE = 512;

export function isFilterDimension(value: unknown): value is FilterDimension {
  return typeof value === "string" && (FILTER_DIMENSIONS as readonly string[]).includes(value);
}

export function isFilterOp(value: unknown): value is FilterOp {
  return typeof value === "string" && (FILTER_OPS as readonly string[]).includes(value);
}

/** The filter a breakdown row stands for (or, with `is_not`, the one that leaves it out). AI assistant rows filter by source. */
export function filterFor(dimension: Dimension, value: string, op: FilterOp = "is"): Filter {
  return { dimension: dimension === "ai_source" ? "source" : dimension, op, value };
}

/**
 * Filters from the page's query, in DIMENSIONS order and then FILTER_OPS order, at most MAX_FILTERS.
 * Unknown parameters, empty or overlong values, and a blank text for the contains operators are ignored.
 */
export function parseFilters(query: Record<string, string | undefined>): Filter[] {
  const out: Filter[] = [];
  for (const dimension of FILTER_DIMENSIONS) {
    for (const op of FILTER_OPS) {
      const raw = query[filterParam(dimension, op)];
      if (raw === undefined || raw === "" || raw.length > MAX_VALUE) continue;
      if (isContains(op)) {
        if (raw.trim() !== "") out.push({ dimension, op, value: raw });
      } else out.push({ dimension, op, value: raw === NONE ? "" : raw });
      if (out.length === MAX_FILTERS) return out;
    }
  }
  return out;
}

/** Query parameter value for a filter value of the is / is not operators. */
export const filterValueParam = (value: string) => (value === "" ? NONE : value);

/** The query patch that adds (or replaces) this filter. */
export const filterPatch = (f: Filter): Record<string, string> => ({ [filterKey(f)]: isContains(f.op) ? f.value : filterValueParam(f.value) });

/** Whether a dimension's value meets the filter. Mirrors `filterPredicate` in clickhouse.ts. */
export function matchesFilter(value: string, f: Filter): boolean {
  switch (f.op ?? "is") {
    case "is":
      return value === f.value;
    case "is_not":
      return value !== f.value;
    case "contains":
      return value.toLowerCase().includes(f.value.toLowerCase());
    case "not_contains":
      return !value.toLowerCase().includes(f.value.toLowerCase());
  }
}

/** Whether this filter also narrows page views, not only visits. */
export const narrowsViews = (f: Filter) => ATTRIBUTION[f.dimension] === "event";
