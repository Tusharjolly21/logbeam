import { percentChange } from "../format";
import type { SiteCard } from "./load";

export const SORTS = [
  { key: "visitors", label: "Visitors" },
  { key: "pageviews", label: "Pageviews" },
  { key: "change", label: "Change" },
  { key: "name", label: "Name" },
] as const;
export type SortKey = (typeof SORTS)[number]["key"];

export const LAYOUTS = ["grid", "list"] as const;
export type Layout = (typeof LAYOUTS)[number];

export interface ViewOptions {
  /** Search text, matched against name and domain, case-insensitive. */
  q: string;
  sort: SortKey;
  layout: Layout;
}

/** Longest search text kept from the URL. */
const MAX_QUERY = 100;

/** Reads `?q=&sort=&view=`. Anything unknown falls back to the defaults (no search, by visitors, grid). */
export function parseViewOptions(query: Record<string, string | undefined>): ViewOptions {
  const sort = SORTS.find((s) => s.key === query.sort)?.key ?? "visitors";
  const layout = (LAYOUTS as readonly string[]).includes(query.view ?? "") ? (query.view as Layout) : "grid";
  return { q: (query.q ?? "").trim().slice(0, MAX_QUERY), sort, layout };
}

export interface Totals {
  visitors: number;
  pageviews: number;
  /** Percent change against the previous period, null when the previous period had none. */
  visitorsChange: number | null;
  pageviewsChange: number | null;
  /** Sites whose numbers loaded. Totals only add these up. */
  counted: number;
}

/** Each card with its visitor change, so sorting and the card show the same figure. */
export interface CardView {
  card: SiteCard;
  change: number | null;
}

export interface AllSitesView {
  cards: CardView[];
  /** Totals over every loaded site, whatever the search, so the header does not jump while typing. */
  totals: Totals;
}

export function allSitesView(cards: readonly SiteCard[], options: Pick<ViewOptions, "q" | "sort">): AllSitesView {
  const needle = options.q.toLowerCase();
  const shown = cards
    .filter((c) => !needle || c.site.name.toLowerCase().includes(needle) || c.site.domain.toLowerCase().includes(needle))
    .map((card) => ({ card, change: card.ok ? percentChange(card.summary.visitors, card.previous.visitors) : null }));
  shown.sort(compare(options.sort));
  return { cards: shown, totals: totalsOf(cards) };
}

const byName = (a: CardView, b: CardView) =>
  a.card.site.name.localeCompare(b.card.site.name, "en", { sensitivity: "base" }) || a.card.site.id.localeCompare(b.card.site.id);

/** Biggest first for numbers; sites that failed to load and changes that cannot be worked out go last; ties by name. */
function compare(sort: SortKey): (a: CardView, b: CardView) => number {
  if (sort === "name") return byName;
  const value = (v: CardView): number | null => {
    if (!v.card.ok) return null;
    if (sort === "change") return v.change;
    return v.card.summary[sort];
  };
  return (a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? byName(a, b) : x === null ? 1 : -1;
    return y - x || byName(a, b);
  };
}

function totalsOf(cards: readonly SiteCard[]): Totals {
  let visitors = 0;
  let pageviews = 0;
  let prevVisitors = 0;
  let prevPageviews = 0;
  let counted = 0;
  for (const c of cards) {
    if (!c.ok) continue;
    counted++;
    visitors += c.summary.visitors;
    pageviews += c.summary.pageviews;
    prevVisitors += c.previous.visitors;
    prevPageviews += c.previous.pageviews;
  }
  return {
    visitors,
    pageviews,
    visitorsChange: percentChange(visitors, prevVisitors),
    pageviewsChange: percentChange(pageviews, prevPageviews),
    counted,
  };
}
