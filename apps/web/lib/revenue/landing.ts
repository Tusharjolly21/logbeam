import type { DateRange } from "../range";
import type { Filter } from "../stats/filters";
import type { Row, StatsSource } from "../stats/types";
import type { AttributionRow, RevenueStats } from "./types";

/**
 * Money made by one landing page: the purchases whose buyer's first page view (in the 30 days before paying, the
 * Revenue page's "Landing page" attribution) was this page, and how many of the visitors who landed on it bought.
 */
export interface LandingMoney {
  /** Net revenue, refunds subtracted, in the period's main currency. */
  revenueCents: number;
  purchases: number;
  /** Paying customers. */
  customers: number;
  /** Visits in the period that started on the page (the Entry pages count). */
  landed: number;
  /** customers / landed, at most 1; null when nobody landed on it in the period. */
  rate: number | null;
}

/** Most landing pages read for the money columns; pages past it show no revenue. */
export const LANDING_MONEY_LIMIT = 1000;

/** Share of the visitors who landed on a page that bought, at most 1 (buyers can have landed before the period). */
export function purchaseRate(customers: number, landed: number): number | null {
  return landed > 0 ? Math.min(1, customers / landed) : null;
}

/** Joins attribution by landing page with the Entry pages counts, by path. Pages with neither are left out. */
export function landingMoney(attribution: readonly AttributionRow[], entries: readonly Row[]): Map<string, LandingMoney> {
  const out = new Map<string, LandingMoney>();
  const landed = new Map(entries.map((r) => [r.key, r.visitors]));
  for (const a of attribution) {
    const visits = landed.get(a.key) ?? 0;
    out.set(a.key, { revenueCents: a.revenueCents, purchases: a.purchases, customers: a.customers, landed: visits, rate: purchaseRate(a.customers, visits) });
  }
  for (const [key, visits] of landed) {
    if (!out.has(key)) out.set(key, { revenueCents: 0, purchases: 0, customers: 0, landed: visits, rate: purchaseRate(0, visits) });
  }
  return out;
}

/** Every landing page's money in `currency` over the range (see LandingMoney). */
export async function loadLandingMoney(store: StatsSource & RevenueStats, siteId: string, range: DateRange, currency: string): Promise<Map<string, LandingMoney>> {
  const [attribution, entries] = await Promise.all([
    store.attribution(siteId, range, "landing", currency, LANDING_MONEY_LIMIT),
    store.breakdown(siteId, range, "entry_page", LANDING_MONEY_LIMIT),
  ]);
  return landingMoney(attribution, entries);
}

/** One page's landing money, without reading every other page's. */
export async function loadPageLandingMoney(store: StatsSource & RevenueStats, siteId: string, range: DateRange, path: string, currency: string): Promise<LandingMoney> {
  const landedHere: Filter[] = [{ dimension: "entry_page", value: path }];
  const [detail, entries] = await Promise.all([store.attributionDetail(siteId, range, "landing", path, currency, 1), store.breakdown(siteId, range, "entry_page", 1, landedHere)]);
  const t = detail.total;
  const landed = entries.find((r) => r.key === path)?.visitors ?? 0;
  return { revenueCents: t.revenueCents, purchases: t.purchases, customers: t.customers, landed, rate: purchaseRate(t.customers, landed) };
}

/** Each landing page's purchase rate, for a table of attribution rows (see landingMoney). */
export function landedRate(attribution: readonly AttributionRow[], entries: readonly Row[]): (path: string) => number | null {
  const money = landingMoney(attribution, entries);
  return (path) => money.get(path)?.rate ?? null;
}
