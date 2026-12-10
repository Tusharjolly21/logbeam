import { hrefWith, type SearchParams } from "./href";

/**
 * Where a detail page (one visitor, one person) goes back to. A link into it from another report
 * adds `?back=<page>`, so "← Realtime" returns to Realtime instead of a list the person never saw.
 * Only these pages are accepted, so the parameter cannot send anyone off the site's dashboard.
 */
export const BACK_PAGES = {
  overview: { path: "", label: "Overview" },
  realtime: { path: "/realtime", label: "Realtime" },
  revenue: { path: "/revenue", label: "Revenue" },
  journeys: { path: "/journeys", label: "Journeys" },
  visitors: { path: "/visitors", label: "All visitors" },
  people: { path: "/people", label: "All people" },
} as const;
export type BackPage = keyof typeof BACK_PAGES;

export const BACK_PARAM = "back";

export function isBackPage(value: unknown): value is BackPage {
  return typeof value === "string" && Object.hasOwn(BACK_PAGES, value);
}

/** The back link of a detail page: the page named by `?back=` when it is a known one, else `fallback`. Keeps the date range. */
export function backTarget(siteId: string, query: SearchParams, fallback: BackPage): { href: string; label: string } {
  const page = BACK_PAGES[isBackPage(query[BACK_PARAM]) ? query[BACK_PARAM] : fallback];
  return { href: hrefWith(`/dashboard/${siteId}${page.path}`, { range: query.range, from: query.from, to: query.to }, {}), label: page.label };
}
