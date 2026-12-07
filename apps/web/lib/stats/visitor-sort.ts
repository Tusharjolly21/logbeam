/** Orders for the visitors list. Every order breaks ties by last activity, then visitor id, so paging is stable. */
export const VISITOR_SORTS = ["recent", "new", "pageviews", "events"] as const;

export type VisitorSort = (typeof VISITOR_SORTS)[number];

export const DEFAULT_VISITOR_SORT: VisitorSort = "recent";

export const VISITOR_SORT_LABELS: Record<VisitorSort, string> = {
  recent: "Recently active",
  new: "Newest first",
  pageviews: "Most page views",
  events: "Most events",
};

/** The order in a sentence, for the list's hint. */
export const VISITOR_SORT_HINTS: Record<VisitorSort, string> = {
  recent: "Most recently active first",
  new: "Newest first, by their first activity in this period",
  pageviews: "Most page views first",
  events: "Most custom events first",
};

/** The `?sort=` value, or the default for anything else. */
export function parseVisitorSort(value: string | undefined): VisitorSort {
  return (VISITOR_SORTS as readonly string[]).includes(value ?? "") ? (value as VisitorSort) : DEFAULT_VISITOR_SORT;
}
