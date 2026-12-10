import type { Row } from "../stats/types";

/**
 * "Why did it change?": turns two periods of visitors and their breakdowns into a plain-language reason.
 *
 * A breakdown value only explains a change when it moved differently from the rest of the traffic. If every
 * source grew 20%, the biggest source "contributed" the most visitors but explains nothing. So each value is
 * scored by its excess: how far it ended from where it would be had it moved at the site's overall rate
 * (`current - previous * overall ratio`). The top scorers that also moved the same way as the total are the
 * drivers. A change with no driver is "broad": it happened everywhere at once.
 *
 * Pure and synchronous: the loader (load.ts) fetches the rows, the UI and alerts only print the result.
 */

/** The breakdowns the explainer reads, in the order it prefers them when two drivers score the same. */
export const EXPLAIN_DIMENSIONS = ["source", "entry_page", "country", "device"] as const;
export type ExplainDimension = (typeof EXPLAIN_DIMENSIONS)[number];

export interface PeriodRows {
  current: readonly Row[];
  previous: readonly Row[];
  /** Whether a list was cut at the query limit, so a value missing from it is small rather than zero. */
  currentTruncated?: boolean;
  previousTruncated?: boolean;
}

export interface ExplainInput {
  /** Visitors in the period and in the one before (the same visitors the KPI tiles show). */
  current: number;
  previous: number;
  breakdowns: Partial<Record<ExplainDimension, PeriodRows>>;
  /** Entry pages of the top source driver's visits, when the loader fetched them: "landing on /pricing". */
  landing?: { source: string; rows: PeriodRows };
}

export interface Driver {
  dimension: ExplainDimension;
  /** The stored value: referrer host, path, country code, device. "" means direct / unknown. */
  key: string;
  current: number;
  previous: number;
  /** current - previous. */
  delta: number;
  /** Visitors above (or below) where this value would be had it moved like the whole site. */
  excess: number;
  /** delta / total delta: how much of the change this value carries. Can pass 1 when others moved the other way. */
  share: number;
  /** It had no visitors in the previous period. */
  isNew: boolean;
  /** It has no visitors in this period. */
  gone: boolean;
}

export type Direction = "up" | "down" | "flat";

export interface Explanation {
  current: number;
  previous: number;
  delta: number;
  /** Relative change (0.62 = +62%), null when the previous period had no visitors. */
  change: number | null;
  direction: Direction;
  /** Up to `MAX_DRIVERS`, strongest first, all moving with the total. Empty when flat or broad. */
  drivers: Driver[];
  /** The top entry page among the lead source driver's visits, when it carries most of that source's change. */
  landing: Driver | null;
  /** The change is real but no single value stands out. */
  broad: boolean;
}

/** A change smaller than this (relative) reads as steady. */
export const MIN_CHANGE = 0.1;
/** ...or smaller than this many visitors. */
export const MIN_VISITORS = 10;
/** A driver carries at least this much of the total change... */
export const MIN_SHARE = 0.2;
/** ...and at least this many visitors of it... */
export const MIN_DRIVER_VISITORS = 3;
/** ...and moved unlike the rest by at least this share of the total change, so a value that only grew with the site is not a reason. */
export const MIN_EXCESS_SHARE = 0.15;
export const MAX_DRIVERS = 3;
/** A source driver leads when its excess is at least this share of the strongest driver's. */
const SOURCE_LEAD = 0.5;
/** A landing page names the lead source's change when it carries at least this much of it. */
const MIN_LANDING_SHARE = 0.5;

const PREFERENCE = new Map<ExplainDimension, number>(EXPLAIN_DIMENSIONS.map((d, i) => [d, i]));

export function directionOf(current: number, previous: number): Direction {
  const delta = current - previous;
  if (Math.abs(delta) < MIN_VISITORS) return "flat";
  if (previous > 0 && Math.abs(delta) / previous < MIN_CHANGE) return "flat";
  return delta > 0 ? "up" : "down";
}

/** One value of a breakdown in both periods. */
export interface PairedRow {
  key: string;
  current: number;
  previous: number;
  /** A side was not in its list but the list was cut, so its number is the list's smallest: an upper bound, not a count. */
  estimated?: boolean;
}

/**
 * Every value of a breakdown with its visitors in both periods. A value cut from a truncated list is at most as big
 * as that list's last row: it is assumed so, never zero, so a long tail value is not mistaken for a brand-new one.
 */
export function pairRows(rows: PeriodRows): PairedRow[] {
  const prev = new Map(rows.previous.map((r) => [r.key, r.visitors]));
  const cur = new Map(rows.current.map((r) => [r.key, r.visitors]));
  const floor = (list: readonly Row[], truncated?: boolean) => (truncated && list.length > 0 ? Math.min(...list.map((r) => r.visitors)) : 0);
  const prevFloor = floor(rows.previous, rows.previousTruncated);
  const curFloor = floor(rows.current, rows.currentTruncated);
  return [...new Set([...cur.keys(), ...prev.keys()])].map((key) => {
    const c = cur.get(key);
    const p = prev.get(key);
    const row: PairedRow = { key, current: c ?? curFloor, previous: p ?? prevFloor };
    if ((c === undefined && curFloor > 0) || (p === undefined && prevFloor > 0)) row.estimated = true;
    return row;
  });
}

/** Every value of one breakdown, scored against the overall ratio. */
function score(dimension: ExplainDimension, rows: PeriodRows, ratio: number, totalDelta: number): Driver[] {
  return pairRows(rows).map(({ key, current: c, previous: p }) => {
    const delta = c - p;
    return {
      dimension,
      key,
      current: c,
      previous: p,
      delta,
      excess: c - p * ratio,
      share: totalDelta === 0 ? 0 : delta / totalDelta,
      isNew: p === 0,
      gone: c === 0,
    };
  });
}

/** Whether a scored value explains a change in `sign` direction. */
function drives(d: Driver, sign: number, totalDelta: number): boolean {
  return Math.sign(d.delta) === sign && d.share >= MIN_SHARE && Math.abs(d.delta) >= MIN_DRIVER_VISITORS && d.excess / totalDelta >= MIN_EXCESS_SHARE;
}

const byStrength = (a: Driver, b: Driver) =>
  Math.abs(b.excess) - Math.abs(a.excess) || Math.abs(b.delta) - Math.abs(a.delta) || PREFERENCE.get(a.dimension)! - PREFERENCE.get(b.dimension)! || a.key.localeCompare(b.key);

export function explainChange(input: ExplainInput): Explanation {
  const { current, previous } = input;
  const delta = current - previous;
  const direction = directionOf(current, previous);
  const base = { current, previous, delta, change: previous > 0 ? delta / previous : null, direction };
  if (direction === "flat") return { ...base, drivers: [], landing: null, broad: false };

  const sign = Math.sign(delta);
  // From nothing, everything is excess; otherwise compare each value with the site's own rate.
  const ratio = previous > 0 ? current / previous : 0;
  const candidates = EXPLAIN_DIMENSIONS.flatMap((d) => {
    const rows = input.breakdowns[d];
    return rows ? score(d, rows, ratio, delta).filter((x) => drives(x, sign, delta)) : [];
  }).sort(byStrength);

  // One driver per dimension: "google.com and bing.com" reads better as two lines of the same card, but the
  // headline should name the strongest reason in each way of slicing traffic, not the same story twice.
  const seen = new Set<ExplainDimension>();
  const drivers: Driver[] = [];
  for (const c of candidates) {
    if (seen.has(c.dimension)) continue;
    seen.add(c.dimension);
    drivers.push(c);
    if (drivers.length === MAX_DRIVERS) break;
  }

  // Where visitors came from is the most useful answer: a source leads when it is close to the strongest driver
  // (a launch post moves its source and its landing page about the same).
  const sourceAt = drivers.findIndex((d) => d.dimension === "source");
  if (sourceAt > 0 && Math.abs(drivers[sourceAt]!.excess) >= SOURCE_LEAD * Math.abs(drivers[0]!.excess)) drivers.unshift(...drivers.splice(sourceAt, 1));

  let landing: Driver | null = null;
  const lead = drivers.find((d) => d.dimension === "source");
  if (lead && input.landing && input.landing.source === lead.key && lead.delta !== 0) {
    const pages = score("entry_page", input.landing.rows, ratio, lead.delta)
      .filter((p) => Math.sign(p.delta) === sign && p.share >= MIN_LANDING_SHARE)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.key.localeCompare(b.key));
    landing = pages[0] ?? null;
  }

  return { ...base, drivers, landing, broad: drivers.length === 0 };
}
