import { hrefWith, type SearchParams } from "../dashboard/href";
import { pageReportHref } from "../pages/href";
import { encodeRow, ROW_PARAM } from "../revenue/drilldown";
import { filterFor, filterPatch } from "../stats/filters";
import type { Highlight } from "./highlights";
import { highlightFigure, highlightLine, type PeriodWords } from "./text";

/** What leads a line: the source's logo (or favicon) when it has one, else the line icon of its kind. Never a letter. */
export type HighlightMark =
  | { kind: "source"; key: string }
  | { kind: "icon"; icon: "page" | "country" | "buyers" | "broken_page" | "rage_click" };

/** One line of the card, ready to draw. */
export interface HighlightCard {
  id: string;
  /** "Source", "Page", "Country", "Buyers", "Broken page", "Rage clicks". */
  label: string;
  mark: HighlightMark;
  sentence: string;
  detail: string;
  /** "−40%", "2.5×", "New", "$240.00"; null when the sentence says it all. */
  figure: string | null;
  /** Which way the figure went, for its arrow. */
  trend: "up" | "down" | null;
  href: string;
  /** What following the link does: "Open page report", "Filter by this source". */
  action: string;
}

export interface HighlightContext {
  siteId: string;
  /** The overview's query: links keep its date range. */
  params: SearchParams;
  words: PeriodWords;
}

function trendOf(current: number, previous: number): "up" | "down" {
  return current >= previous ? "up" : "down";
}

/**
 * Where each line leads, so a fact is one click from its evidence: a page to its page report, a source or country to
 * the overview filtered by it, buyers to their revenue attribution row, a problem to the Problems report.
 */
export function highlightCard(h: Highlight, ctx: HighlightContext): HighlightCard {
  const { siteId, params, words } = ctx;
  const base = `/dashboard/${siteId}`;
  const range = { range: params.range, from: params.from, to: params.to };
  const { sentence, detail } = highlightLine(h, words);
  const figure = highlightFigure(h);
  const common = { sentence, detail, figure };
  switch (h.kind) {
    case "traffic": {
      const m = h.move;
      const id = `traffic:${m.dimension}:${m.key}`;
      if (m.dimension === "source") {
        const mark: HighlightMark = { kind: "source", key: m.key };
        const trend = h.page ? trendOf(h.page.current, h.page.previous) : trendOf(m.current, m.previous);
        return h.page
          ? { id, label: "Source", mark, ...common, trend, href: pageReportHref(siteId, h.page.key, params, "overview"), action: "Open page report" }
          : { id, label: "Source", mark, ...common, trend, href: hrefWith(base, params, filterPatch(filterFor("source", m.key))), action: "Filter by this source" };
      }
      if (m.dimension === "page") {
        return { id, label: "Page", mark: { kind: "icon", icon: "page" }, ...common, trend: trendOf(m.current, m.previous), href: pageReportHref(siteId, m.key, params, "overview"), action: "Open page report" };
      }
      return {
        id,
        label: "Country",
        mark: { kind: "icon", icon: "country" },
        ...common,
        trend: trendOf(m.current, m.previous),
        href: hrefWith(base, params, filterPatch(filterFor("country", m.key))),
        action: "Filter by this country",
      };
    }
    case "buyers":
      return {
        id: `buyers:${h.source}`,
        label: "Buyers",
        mark: { kind: "source", key: h.source },
        ...common,
        trend: null,
        href: hrefWith(`${base}/revenue`, range, { tab: "attribution", [ROW_PARAM]: encodeRow(h.source) }),
        action: "See these buyers",
      };
    case "broken_page":
      return { id: `broken:${h.path}`, label: "Broken page", mark: { kind: "icon", icon: "broken_page" }, ...common, trend: null, href: hrefWith(`${base}/problems`, range, {}), action: "See site problems" };
    case "rage_click":
      return { id: `rage:${h.path}:${h.target}`, label: "Rage clicks", mark: { kind: "icon", icon: "rage_click" }, ...common, trend: null, href: hrefWith(`${base}/problems`, range, {}), action: "See site problems" };
  }
}
