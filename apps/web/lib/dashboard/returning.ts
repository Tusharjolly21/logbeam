import { knownVisits, returningShare, type ReturningSplit, type VisitorKind } from "../stats/returning";

export interface ReturningRow {
  kind: VisitorKind;
  visits: number;
  /** Share of the known visits, 0-1. */
  share: number;
}

/**
 * What the New vs returning card shows:
 * - `data`: some visits came with a remembered id, so new and returning can be told apart;
 * - `private`: the site is in Private mode and nothing in the period can be told apart: say why, offer to turn it on;
 * - `waiting`: Product mode is on but no visit in the period had a remembered id (the tag may still lack
 *   data-mode="product"): say so instead of showing 0% (see the empty-state rule);
 * - `empty`: no visits at all in the period.
 */
export type ReturningCardState =
  | { kind: "data"; share: number; rows: ReturningRow[]; unknown: number }
  | { kind: "private" }
  | { kind: "waiting"; unknown: number }
  | { kind: "empty" };

export function returningCardState(split: ReturningSplit, mode: string): ReturningCardState {
  const known = knownVisits(split);
  if (known > 0) {
    const rows: ReturningRow[] = (["returning", "new"] as const).map((kind) => ({ kind, visits: split[kind], share: split[kind] / known }));
    return { kind: "data", share: returningShare(split)! / 100, rows, unknown: split.unknown };
  }
  if (mode !== "product") return { kind: "private" };
  return split.unknown > 0 ? { kind: "waiting", unknown: split.unknown } : { kind: "empty" };
}
