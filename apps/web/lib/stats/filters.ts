import { ATTRIBUTION, DIMENSIONS, type Dimension } from "./dimensions";
import { isVisitorKind } from "./returning";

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
 *
 * Custom properties (`prop`, with the property's name) filter visits only, by the events sent during them, page
 * views and custom events alike: "plan is pro" keeps visits with an event whose `plan` is "pro", and "plan is
 * not pro" keeps visits with no such event (a visit without the property at all is kept). Values read as in the
 * event property report: strings as they are, anything else as its JSON text, a missing property as "".
 */
export type FilterDimension = Exclude<Dimension, "ai_source">;

export const FILTER_DIMENSIONS = DIMENSIONS.filter((d): d is FilterDimension => d !== "ai_source");

export const FILTER_OPS = ["is", "is_not", "contains", "not_contains"] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

/** The dimension of a custom property filter; `property` names the property. */
export const PROP = "prop";

/**
 * The dimension of the "Visitor is new / returning" filter (see returning.ts). It picks whole visits by whether the
 * visitor had been on the site on an earlier day. Only `is` and `is_not`; values are VISITOR_KINDS.
 */
export const VISITOR = "visitor";

/** Operators the visitor filter takes. */
export const VISITOR_OPS = ["is", "is_not"] as const satisfies readonly FilterOp[];

export interface Filter {
  dimension: FilterDimension | typeof PROP | typeof VISITOR;
  /** How the value is compared. Default `is`. */
  op?: FilterOp;
  /** "" means none / unknown (direct traffic, no UTM tag...). Never empty for the contains operators. */
  value: string;
  /** For `prop` filters: the property's name. */
  property?: string;
}

/** A custom property name a filter may use: what the tracker sends as a props key. */
export const PROPERTY_RE = /^[A-Za-z0-9_$:.@-]{1,64}$/;

const PARAM_PREFIX: Record<FilterOp, string> = { is: "f_", is_not: "fn_", contains: "fc_", not_contains: "fnc_" };

/** Most filters one report takes, to keep its queries bounded. */
export const MAX_FILTERS = 20;

/**
 * Query parameter of a filter, e.g. `f_source`, `fn_country` (is not), `fc_page` (contains), `fnc_page` (does not contain),
 * and `f_prop.plan` for the custom property `plan`.
 */
export const filterParam = (dimension: Filter["dimension"], op: FilterOp = "is", property?: string) => `${PARAM_PREFIX[op]}${dimension === PROP ? `prop.${property}` : dimension}`;

/** Query parameter of this filter. */
export const filterKey = (f: Filter) => filterParam(f.dimension, f.op, f.property);

/** Every dimension filter query parameter, for links that keep the page's filters. Property filters: see isFilterParam. */
export const FILTER_PARAMS: readonly string[] = [
  ...FILTER_DIMENSIONS.flatMap((d) => FILTER_OPS.map((op) => filterParam(d, op))),
  ...VISITOR_OPS.map((op) => filterParam(VISITOR, op)),
];

const PROP_PARAM_RE = /^(f|fn|fc|fnc)_prop\.(.+)$/;
const OP_OF_PREFIX: Record<string, FilterOp> = { f: "is", fn: "is_not", fc: "contains", fnc: "not_contains" };

/** Whether a query parameter is a filter: a dimension's, or a custom property's with a valid name. */
export function isFilterParam(key: string): boolean {
  if (FILTER_PARAMS.includes(key)) return true;
  const m = PROP_PARAM_RE.exec(key);
  return !!m && PROPERTY_RE.test(m[2]!);
}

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
  const add = (f: Omit<Filter, "value">, raw: string | undefined) => {
    if (raw === undefined || raw === "" || raw.length > MAX_VALUE) return;
    if (isContains(f.op)) {
      if (raw.trim() !== "") out.push({ ...f, value: raw });
    } else out.push({ ...f, value: raw === NONE ? "" : raw });
  };
  for (const dimension of FILTER_DIMENSIONS) {
    for (const op of FILTER_OPS) {
      add({ dimension, op }, query[filterParam(dimension, op)]);
      if (out.length === MAX_FILTERS) return out;
    }
  }
  // "Visitor is new / returning": only the known kinds, so a typo never turns into a filter that matches nothing.
  for (const op of VISITOR_OPS) {
    const raw = query[filterParam(VISITOR, op)];
    if (isVisitorKind(raw)) out.push({ dimension: VISITOR, op, value: raw });
    if (out.length === MAX_FILTERS) return out;
  }
  // Property filters after the dimensions, by property name and then operator, so the order never depends on the URL.
  const props = Object.keys(query)
    .map((key) => ({ key, m: PROP_PARAM_RE.exec(key) }))
    .filter((p): p is { key: string; m: RegExpExecArray } => !!p.m && PROPERTY_RE.test(p.m[2]!))
    .map(({ key, m }) => ({ key, property: m[2]!, op: OP_OF_PREFIX[m[1]!]! }))
    .sort((a, b) => (a.property < b.property ? -1 : a.property > b.property ? 1 : FILTER_OPS.indexOf(a.op) - FILTER_OPS.indexOf(b.op)));
  for (const p of props) {
    add({ dimension: PROP, op: p.op, property: p.property }, query[p.key]);
    if (out.length === MAX_FILTERS) return out;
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

/** Whether this filter also narrows page views, not only visits. Property and visitor filters never do. */
export const narrowsViews = (f: Filter) => f.dimension !== PROP && f.dimension !== VISITOR && ATTRIBUTION[f.dimension] === "event";

/** Filters on a dimension of the page views themselves: everything but property and visitor filters. */
export const isDimensionFilter = (f: Filter): f is Filter & { dimension: FilterDimension } => f.dimension !== PROP && f.dimension !== VISITOR;
