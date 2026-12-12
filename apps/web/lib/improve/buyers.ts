import { shareStandsOut } from "./significance";
import type { ImproveInput, Tip } from "./types";

/**
 * Sources that bring far more (or far fewer) buyers than their share of visits would suggest. Two plain facts side by
 * side, both as the Revenue and Overview pages count them: the share of the period's buyers whose first visit in the
 * 30 days before paying came from the source, and the source's share of the period's visits. A tip only shows when
 * the gap is big and the buyer count is too far from the visit share to be chance (an exact binomial test).
 */

/** The period needs this many buyers (paying customers) before shares of them mean anything. */
export const MIN_BUYERS = 10;
/** "Fewer buyers" needs more of them, since it is a claim about what did not happen. */
export const MIN_BUYERS_FOR_FEWER = 20;
/** A source needs this many visits to be tested at all. */
export const MIN_SOURCE_VISITS = 30;
/** "More": the source's share of buyers is at least this many times its share of visits... */
export const MIN_MORE_RATIO = 2;
/** ...and it brought at least this many buyers. */
export const MIN_SOURCE_BUYERS = 3;
/** "Fewer": its share of visits is at least this... */
export const MIN_FEWER_VISIT_SHARE = 0.1;
/** ...and its share of buyers at most this part of it. */
export const MAX_FEWER_RATIO = 1 / 3;

export function buyerTips(buyers: ImproveInput["buyers"]): Tip[] {
  if (!buyers || !buyers.currency || buyers.allVisits <= 0) return [];
  const allBuyers = buyers.bySource.reduce((n, r) => n + r.customers, 0);
  if (allBuyers < MIN_BUYERS) return [];
  const visitsOf = new Map(buyers.visits.map((r) => [r.key, r.visitors]));
  // Direct visits ("") are left out: "visits with no referrer bring buyers" is nothing to act on.
  const tested = buyers.visits.filter((r) => r.key !== "" && r.visitors >= MIN_SOURCE_VISITS && r.visitors < buyers.allVisits);
  const out: Tip[] = [];
  for (const source of tested) {
    const visits = visitsOf.get(source.key) ?? 0;
    const row = buyers.bySource.find((r) => r.key === source.key);
    const got = row?.customers ?? 0;
    const visitShare = visits / buyers.allVisits;
    const buyerShare = got / allBuyers;
    const base = { kind: "buyer_source" as const, source: source.key, buyers: got, allBuyers, visits, allVisits: buyers.allVisits, revenueCents: row?.revenueCents ?? 0, currency: buyers.currency };
    if (got >= MIN_SOURCE_BUYERS && buyerShare >= MIN_MORE_RATIO * visitShare && shareStandsOut(got, allBuyers, visitShare, "above", tested.length)) {
      out.push({ ...base, direction: "more", impact: got - allBuyers * visitShare });
    } else if (
      allBuyers >= MIN_BUYERS_FOR_FEWER &&
      visitShare >= MIN_FEWER_VISIT_SHARE &&
      buyerShare <= MAX_FEWER_RATIO * visitShare &&
      shareStandsOut(got, allBuyers, visitShare, "below", tested.length)
    ) {
      out.push({ ...base, direction: "fewer", impact: allBuyers * visitShare - got });
    }
  }
  return out;
}
