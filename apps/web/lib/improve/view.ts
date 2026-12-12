import { hrefWith, type SearchParams } from "../dashboard/href";
import { encodeRow, ROW_PARAM } from "../revenue/drilldown";
import { filterFor, filterPatch } from "../stats/filters";
import { tipId } from "./pick";
import { tipWords, type TipWords } from "./text";
import type { Tip } from "./types";

/** What leads a row: a source's logo when it has one, else the kind's line icon. Never a letter. */
export type TipMark =
  | { kind: "source"; key: string }
  | { kind: "icon"; icon: "broken_page" | "rage_click" | "form_left" | "slow_page" | "landing_bounce" | "mobile" | "desktop" | "funnel_leak" };

/** One row of the page, ready to draw. */
export interface TipCard extends TipWords {
  id: string;
  mark: TipMark;
  /** The report that shows the same numbers. */
  href: string;
  /** What following the link does. */
  action: string;
}

/**
 * Where each tip leads: the report its numbers come from, filtered the same way, so following the link shows the
 * very figures in the sentence. Links keep the page's date range.
 */
export function tipCard(t: Tip, siteId: string, params: SearchParams): TipCard {
  const base = `/dashboard/${siteId}`;
  const range = { range: params.range, from: params.from, to: params.to };
  const common = { id: tipId(t), ...tipWords(t) };
  switch (t.kind) {
    case "broken_page":
    case "rage_click":
    case "form_left":
      return { ...common, mark: { kind: "icon", icon: t.kind }, href: hrefWith(`${base}/problems`, range, {}), action: "See site problems" };
    case "slow_page":
      return { ...common, mark: { kind: "icon", icon: "slow_page" }, href: hrefWith(`${base}/vitals`, range, { metric: t.metric }), action: "See page speed" };
    case "landing_bounce":
      return { ...common, mark: { kind: "icon", icon: "landing_bounce" }, href: hrefWith(base, range, filterPatch(filterFor("entry_page", t.path))), action: "See these visits" };
    case "device_bounce":
      return { ...common, mark: { kind: "icon", icon: t.worse }, href: hrefWith(base, range, filterPatch(filterFor("device", t.worse))), action: "See these visits" };
    case "funnel_leak":
      return { ...common, mark: { kind: "icon", icon: "funnel_leak" }, href: hrefWith(`${base}/funnels`, range, { funnel: t.funnelId }), action: "Open funnel" };
    case "buyer_source":
      return {
        ...common,
        mark: { kind: "source", key: t.source },
        href: hrefWith(`${base}/revenue`, range, { tab: "attribution", [ROW_PARAM]: encodeRow(t.source) }),
        action: "See these buyers",
      };
  }
}
