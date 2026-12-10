import { pairRows, type PairedRow, type PeriodRows } from "../insights/explain";
import type { AttributionRow } from "../revenue/types";
import type { ProblemsReport } from "../stats/problems";

/**
 * "Things to know": the few facts about a period a site owner would want to hear first, picked by rules, no model.
 *
 * Two families of candidates:
 * - Changes against the period before: a source, page or country that moved unlike the rest of the traffic, a new
 *   source or country, and for a source that moved, the landing page that carries it ("/pricing lost 40% of its
 *   Google visitors"). These need a period before that LogBeam fully counted (`comparable`), or "new" would only mean
 *   "new to LogBeam".
 * - Facts of this period alone: the source that sent the most buyers, the most visited broken page, the spot people
 *   rage-clicked most.
 *
 * Every candidate gets an impact in visitors (how many visitors' worth of difference it stands for); the strongest few
 * win, with no two about the same source, page or country. Pure: load.ts reads the rows, text.ts words the result.
 */

/** The breakdowns highlights read. "page" is every page viewed (not only where visits started). */
export type TrafficDimension = "source" | "page" | "country";

export interface HighlightInput {
  /** Visitors in the period and the one before (the same numbers as the overview tiles). */
  visitors: { current: number; previous: number };
  /** The period before was wholly counted by LogBeam, so changes against it are real. */
  comparable: boolean;
  breakdowns: Partial<Record<TrafficDimension, PeriodRows>>;
  /** Entry pages of visits from a source, for the sources `sourcesToSplit` named. */
  sourcePages?: readonly { source: string; rows: PeriodRows }[];
  /** First-touch attribution by source in the period's main currency; `previous` null when not comparable. */
  buyers?: { currency: string; current: readonly AttributionRow[]; previous: readonly AttributionRow[] | null } | null;
  /** This period's problems from the problems add-on, null when the site sends none. */
  problems?: ProblemsReport | null;
}

/** A value of a breakdown that moved. `current`/`previous` are visitors. */
export interface TrafficMove extends PairedRow {
  dimension: TrafficDimension;
  isNew: boolean;
  gone: boolean;
  /** Visitors above (or below) where it would be had it moved at the site's own rate. */
  excess: number;
}

export type Highlight =
  | {
      kind: "traffic";
      move: TrafficMove;
      /** For a source: the landing page carrying most of its change, with that source's visitors to it. */
      page: PairedRow | null;
      impact: number;
    }
  | { kind: "buyers"; source: string; buyers: number; revenueCents: number; currency: string; previousBuyers: number | null; impact: number }
  | { kind: "broken_page"; path: string; hits: number; from: string | null; impact: number }
  | { kind: "rage_click"; path: string; target: string; bursts: number; visitors: number; impact: number };

export type HighlightKind = Highlight["kind"];

/** At most this many things to know. */
export const MAX_HIGHLIGHTS = 3;
/** ...and at most this many of one kind, so three source changes don't crowd out a broken page. */
const MAX_PER_KIND = 2;
/** A change smaller than this (relative to before) is not news. */
export const MIN_CHANGE = 0.25;
/** A change needs at least this many visitors... */
export const MIN_DELTA = 10;
/** ...or this share of the site's visitors, whichever is more, so a big site is not told about 10 visitors. */
const MIN_DELTA_SHARE = 0.02;
/** Something new (a source, a page, a country) needs at least this many visitors... */
export const MIN_NEW = 3;
/** ...or this share of the site's visitors. */
const MIN_NEW_SHARE = 0.005;
/** Sources whose landing pages load.ts reads. */
export const MAX_SPLIT_SOURCES = 2;
/** A landing page names a source's change when it carries at least this much of it. */
const MIN_PAGE_SHARE = 0.5;
/** A broken page or rage-click spot needs at least this many hits to be worth a line. */
export const MIN_PROBLEM_HITS = 3;
/** A broken visit or a frustrated visitor weighs this many ordinary visitors. */
const PROBLEM_WEIGHT = 2;
/** A buyer weighs what it takes to get one (visitors per buyer), within these bounds. */
const BUYER_WEIGHT = { min: 10, max: 1000 } as const;

const KIND_ORDER: Record<HighlightKind, number> = { buyers: 0, traffic: 1, broken_page: 2, rage_click: 3 };
const DIMENSION_ORDER: Record<TrafficDimension, number> = { source: 0, page: 1, country: 2 };

/** Smallest change, in visitors, worth a line for a site of this size. */
export function minDelta(visitors: { current: number; previous: number }): number {
  return Math.max(MIN_DELTA, Math.round(MIN_DELTA_SHARE * Math.max(visitors.current, visitors.previous)));
}

function minNew(visitors: { current: number; previous: number }): number {
  return Math.max(MIN_NEW, Math.round(MIN_NEW_SHARE * Math.max(visitors.current, visitors.previous)));
}

/**
 * Values of one breakdown that moved enough to mention, strongest first. A value only counts when it moved unlike the
 * site: if everything grew 30%, Google growing 30% is not news. "" (direct, unknown) is never new or gone.
 */
export function trafficMoves(input: HighlightInput, dimension: TrafficDimension): TrafficMove[] {
  const rows = input.breakdowns[dimension];
  if (!input.comparable || !rows) return [];
  const { current, previous } = input.visitors;
  const ratio = previous > 0 ? current / previous : 0;
  const least = minDelta(input.visitors);
  const leastNew = minNew(input.visitors);
  const out: TrafficMove[] = [];
  for (const r of pairRows(rows)) {
    // A value under a list's cut has no exact count: what it did is unknown, so it says nothing.
    if (r.estimated) continue;
    const delta = r.current - r.previous;
    const move: TrafficMove = { ...r, dimension, isNew: r.previous === 0, gone: r.current === 0, excess: r.current - r.previous * ratio };
    if (delta === 0 || Math.sign(move.excess) !== Math.sign(delta)) continue;
    if (move.isNew) {
      if (r.key === "" || r.current < leastNew) continue;
    } else {
      if (move.gone && r.key === "") continue;
      if (Math.abs(delta) < least || Math.abs(delta) / r.previous < MIN_CHANGE || Math.abs(move.excess) < least) continue;
    }
    out.push(move);
  }
  // On a tie a named value goes first: "Google" says more than "direct visits".
  return out.sort((a, b) => Math.abs(b.excess) - Math.abs(a.excess) || Number(a.key === "") - Number(b.key === "") || a.key.localeCompare(b.key));
}

/** The sources whose landing pages are worth reading: the strongest named ones that moved but are neither new nor gone. */
export function sourcesToSplit(input: HighlightInput): string[] {
  return trafficMoves(input, "source")
    .filter((m) => m.key !== "" && !m.isNew && !m.gone)
    .slice(0, MAX_SPLIT_SOURCES)
    .map((m) => m.key);
}

/** The landing page carrying most of a source's change, in the same direction, or null. */
function pageOf(move: TrafficMove, input: HighlightInput): PairedRow | null {
  const split = input.sourcePages?.find((s) => s.source === move.key);
  if (move.dimension !== "source" || !split || move.isNew || move.gone) return null;
  const delta = move.current - move.previous;
  const best = pairRows(split.rows)
    .filter((p) => p.key !== "" && !p.estimated && Math.sign(p.current - p.previous) === Math.sign(delta) && Math.abs(p.current - p.previous) >= MIN_PAGE_SHARE * Math.abs(delta))
    .sort((a, b) => Math.abs(b.current - b.previous) - Math.abs(a.current - a.previous) || a.key.localeCompare(b.key))[0];
  return best ?? null;
}

function trafficHighlights(input: HighlightInput): Highlight[] {
  return (["source", "page", "country"] as const).flatMap((d) =>
    trafficMoves(input, d).map((move): Highlight => ({ kind: "traffic", move, page: pageOf(move, input), impact: Math.abs(move.excess) })),
  );
}

/** The source that sent the most buyers. Visits with no known source are left out: "direct visits sent 3 buyers" says little. */
function buyersHighlight(input: HighlightInput): Highlight[] {
  const b = input.buyers;
  if (!b || !b.currency) return [];
  const top = b.current
    .filter((r) => r.key !== "" && r.customers > 0)
    .sort((x, y) => y.customers - x.customers || y.revenueCents - x.revenueCents || x.key.localeCompare(y.key))[0];
  if (!top) return [];
  const allBuyers = b.current.reduce((n, r) => n + r.customers, 0);
  const weight = Math.min(BUYER_WEIGHT.max, Math.max(BUYER_WEIGHT.min, input.visitors.current / Math.max(1, allBuyers)));
  const previousBuyers = b.previous ? (b.previous.find((r) => r.key === top.key)?.customers ?? 0) : null;
  return [{ kind: "buyers", source: top.key, buyers: top.customers, revenueCents: top.revenueCents, currency: b.currency, previousBuyers, impact: top.customers * weight }];
}

function problemHighlights(input: HighlightInput): Highlight[] {
  const p = input.problems;
  if (!p) return [];
  const out: Highlight[] = [];
  const page = p.notFound.pages[0];
  if (page && page.hits >= MIN_PROBLEM_HITS) {
    // Name where they came from only when one place sent most of them.
    const lead = page.sources[0];
    const from = lead && lead.from !== "" && lead.hits * 2 > page.hits ? lead.from : null;
    out.push({ kind: "broken_page", path: page.path, hits: page.hits, from, impact: page.hits * PROBLEM_WEIGHT });
  }
  const spot = p.rage.spots[0];
  if (spot && spot.bursts >= MIN_PROBLEM_HITS) {
    out.push({ kind: "rage_click", path: spot.path, target: spot.target, bursts: spot.bursts, visitors: spot.visitors, impact: spot.visitors * PROBLEM_WEIGHT });
  }
  return out;
}

/** What a highlight is about, so two lines never tell the same story ("source:google.com", "page:/pricing"). */
export function subjectsOf(h: Highlight): string[] {
  switch (h.kind) {
    case "traffic":
      return [`${h.move.dimension}:${h.move.key}`, ...(h.page ? [`page:${h.page.key}`] : [])];
    case "buyers":
      return [`source:${h.source}`];
    case "broken_page":
    case "rage_click":
      return [`page:${h.path}`];
  }
}

function sortKey(h: Highlight): string {
  switch (h.kind) {
    case "traffic":
      // Direct traffic ("") after named values on a tie.
      return `${DIMENSION_ORDER[h.move.dimension]}${h.move.key || "\uffff"}`;
    case "buyers":
      return h.source;
    case "broken_page":
      return h.path;
    case "rage_click":
      return `${h.path}\u0000${h.target}`;
  }
}

const byImpact = (a: Highlight, b: Highlight) =>
  b.impact - a.impact || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0);

/** The things to know, strongest first, at most MAX_HIGHLIGHTS. Empty when nothing stands out. */
export function pickHighlights(input: HighlightInput): Highlight[] {
  const candidates = [...buyersHighlight(input), ...trafficHighlights(input), ...problemHighlights(input)].sort(byImpact);
  const taken = new Set<string>();
  const perKind = new Map<HighlightKind, number>();
  const out: Highlight[] = [];
  for (const h of candidates) {
    const subjects = subjectsOf(h);
    if (subjects.some((s) => taken.has(s)) || (perKind.get(h.kind) ?? 0) >= MAX_PER_KIND) continue;
    subjects.forEach((s) => taken.add(s));
    perKind.set(h.kind, (perKind.get(h.kind) ?? 0) + 1);
    out.push(h);
    if (out.length === MAX_HIGHLIGHTS) break;
  }
  return out;
}
