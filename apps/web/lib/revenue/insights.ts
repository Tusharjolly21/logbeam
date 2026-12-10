import { buildJourney } from "../journeys/build";
import { LOOKBACK_DAYS } from "../journeys/load";
import type { Journey } from "../journeys/types";
import type { DateRange } from "../range";
import type { EventStats, Row, StatsSource } from "../stats/types";
import { localFields, weekdayMonday0 } from "../timezone";
import type { PurchaseRow, RevenueStats, VisitorEvent } from "./types";

/**
 * "What makes people buy": patterns behind the period's purchases, worked out from each buyer's
 * events before they paid. Everything is in the period's main currency; free purchases are left out.
 */

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Starts of the purchase-times grid's 3-hour blocks. */
export const BLOCKS = ["12am", "3am", "6am", "9am", "12pm", "3pm", "6pm", "9pm"];
/** "9pm–12am": a 3-hour block of the purchase-times grid. */
export const blockLabel = (b: number) => `${BLOCKS[b]}–${BLOCKS[(b + 1) % 8]}`;

/** Most purchases read. Past this the page covers the newest ones and says so. */
export const MAX_INSIGHT_PURCHASES = 2000;
const MAX_BUYER_EVENTS = 50_000;
/** A source or country needs this many visitors before its purchase rate is ranked, so 1 of 1 is not "100%". */
export const MIN_RATE_VISITORS = 10;
const TOP = 5;

/** Revenue of one value (a device, browser, OS) and its share of the period's revenue. */
export interface RevenueShare {
  key: string;
  cents: number;
  /** 0..1 of the period's revenue. */
  share: number;
}

/** A source or country: what its buyers paid, and how many of its visitors bought. */
export interface BuyerRow {
  key: string;
  cents: number;
  buyers: number;
  visitors: number;
  /** Buyers out of visitors, 0..1; null below MIN_RATE_VISITORS visitors. */
  rate: number | null;
}

/** A custom event: how many of the people who did it went on to buy. */
export interface EventRow {
  name: string;
  /** Buyers who did the event before paying. */
  buyers: number;
  /** Visitors who did the event in the period. */
  visitors: number;
  rate: number;
}

export interface Bucket {
  label: string;
  /** Buyers in the bucket. */
  count: number;
}

export interface BuyerInsights {
  currency: string;
  revenueCents: number;
  purchases: number;
  buyers: number;
  /** Largest first, each list at most TOP long. */
  devices: RevenueShare[];
  browsers: RevenueShare[];
  os: RevenueShare[];
  /** Buyers who paid during their first visit. */
  firstVisitBuyers: number;
  /** Buyers by visits up to their first purchase: 1, 2 ... 9, 10+. */
  visitsToPurchase: Bucket[];
  /** Buyers by time from first seen (within LOOKBACK_DAYS) to their first purchase. */
  daysToPurchase: Bucket[];
  /** Median days from first seen to first purchase, one decimal; null without buyers. */
  medianDays: number | null;
  sourcesByRevenue: BuyerRow[];
  sourcesByRate: BuyerRow[];
  countriesByRevenue: BuyerRow[];
  countriesByRate: BuyerRow[];
  /** Custom events done before buying, best purchase rate first. */
  events: EventRow[];
  /** Purchases by weekday (0 = Monday) and 3-hour block (0 = midnight to 3am), in the site's time zone. */
  times: number[][];
  /** The busiest weekday and block, or null without purchases. */
  peak: { weekday: number; block: number } | null;
  /** True when there were more purchases than MAX_INSIGHT_PURCHASES. */
  partial: boolean;
}

/** What the insights read: purchases with their buyers' earlier events, and the period's visitors per source, country and event. */
export interface InsightInput {
  currency: string;
  purchases: readonly PurchaseRow[];
  events: readonly VisitorEvent[];
  sources: readonly Row[];
  countries: readonly Row[];
  /** Custom events of the period with their visitors. */
  eventVisitors: readonly { key: string; visitors: number }[];
  timeZone: string;
  partial: boolean;
}

const DAY = 86_400;
const DAY_BUCKETS: { label: string; upTo: number }[] = [
  { label: "Same day", upTo: 1 },
  { label: "1 day", upTo: 2 },
  { label: "2 days", upTo: 3 },
  { label: "3 days", upTo: 4 },
  { label: "4–7 days", upTo: 8 },
  { label: "1–2 weeks", upTo: 15 },
  { label: "2+ weeks", upTo: Infinity },
];

function shares(values: Map<string, number>, total: number): RevenueShare[] {
  return [...values]
    .map(([key, cents]) => ({ key, cents, share: total > 0 ? cents / total : 0 }))
    .sort((a, b) => b.cents - a.cents || a.key.localeCompare(b.key))
    .slice(0, TOP);
}

const add = (m: Map<string, number>, key: string, n: number) => m.set(key, (m.get(key) ?? 0) + n);

/** `rankUnknown`: whether the "" row (direct traffic, an unknown country) may be ranked by rate. */
function buyerRows(cents: Map<string, number>, buyers: Map<string, Set<string>>, visitors: readonly Row[], rankUnknown: boolean): { byRevenue: BuyerRow[]; byRate: BuyerRow[] } {
  const seen = new Map(visitors.map((r) => [r.key, r.visitors]));
  const rows = [...cents].map(([key, c]) => {
    const b = buyers.get(key)?.size ?? 0;
    const v = Math.max(seen.get(key) ?? 0, b);
    return { key, cents: c, buyers: b, visitors: v, rate: v >= MIN_RATE_VISITORS ? b / v : null };
  });
  return {
    byRevenue: [...rows].sort((a, b) => b.cents - a.cents || a.key.localeCompare(b.key)).slice(0, TOP),
    byRate: rows
      .filter((r) => r.rate !== null && (rankUnknown || r.key !== ""))
      .sort((a, b) => b.rate! - a.rate! || b.buyers - a.buyers || a.key.localeCompare(b.key))
      .slice(0, TOP),
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Works the insights out of already-read data. Pure, so it is the same for every store. */
export function buyerInsights(input: InsightInput): BuyerInsights {
  const paid = input.purchases.filter((p) => p.currency === input.currency && p.amountCents > 0);
  const byVisitor = new Map<string, VisitorEvent[]>();
  for (const e of input.events) {
    const list = byVisitor.get(e.visitorId);
    if (list) list.push(e);
    else byVisitor.set(e.visitorId, [e]);
  }
  const journeyOf = (p: PurchaseRow): Journey | null => buildJourney(byVisitor.get(p.visitorId) ?? [], { until: new Date(p.ts) });

  const revenueCents = paid.reduce((n, p) => n + p.amountCents, 0);
  const device = new Map<string, number>();
  const browser = new Map<string, number>();
  const os = new Map<string, number>();
  const sourceCents = new Map<string, number>();
  const sourceBuyers = new Map<string, Set<string>>();
  const countryCents = new Map<string, number>();
  const countryBuyers = new Map<string, Set<string>>();
  const times = Array.from({ length: 7 }, () => Array<number>(8).fill(0));
  const firstPurchase = new Map<string, { p: PurchaseRow; j: Journey | null }>();

  for (const p of paid) {
    const j = journeyOf(p);
    add(device, j?.device ?? "", p.amountCents);
    add(browser, j?.browser ?? "", p.amountCents);
    add(os, j?.os ?? "", p.amountCents);
    const source = j?.cameFrom ?? "";
    const country = j?.country ?? "";
    add(sourceCents, source, p.amountCents);
    add(countryCents, country, p.amountCents);
    (sourceBuyers.get(source) ?? sourceBuyers.set(source, new Set()).get(source)!).add(p.customer);
    (countryBuyers.get(country) ?? countryBuyers.set(country, new Set()).get(country)!).add(p.customer);
    const local = localFields(new Date(p.ts), input.timeZone);
    times[weekdayMonday0(local)]![Math.floor(local.hour / 3)]! += 1;
    const earlier = firstPurchase.get(p.customer);
    if (!earlier || Date.parse(p.ts) < Date.parse(earlier.p.ts)) firstPurchase.set(p.customer, { p, j });
  }

  const visits = Array<number>(10).fill(0);
  const dayCounts = Array<number>(DAY_BUCKETS.length).fill(0);
  const daysTaken: number[] = [];
  const didBefore = new Map<string, Set<string>>();
  let firstVisitBuyers = 0;
  for (const [customer, { p, j }] of firstPurchase) {
    const count = Math.max(1, j?.visitCount ?? 1);
    visits[Math.min(count, 10) - 1]! += 1;
    if (count === 1) firstVisitBuyers++;
    const seconds = j ? Math.max(0, (Date.parse(p.ts) - Date.parse(j.firstSeen)) / 1000) : 0;
    daysTaken.push(seconds / DAY);
    dayCounts[DAY_BUCKETS.findIndex((b) => seconds / DAY < b.upTo)]! += 1;
    for (const v of j?.visits ?? []) for (const s of v.steps) if (s.kind === "event" && s.name) (didBefore.get(s.name) ?? didBefore.set(s.name, new Set()).get(s.name)!).add(customer);
  }

  const sources = buyerRows(sourceCents, sourceBuyers, input.sources, true);
  const countries = buyerRows(countryCents, countryBuyers, input.countries, false);
  const eventVisitors = new Map(input.eventVisitors.map((e) => [e.key, e.visitors]));
  const events = [...didBefore]
    .map(([name, buyers]) => {
      const visitors = Math.max(eventVisitors.get(name) ?? 0, buyers.size);
      return { name, buyers: buyers.size, visitors, rate: buyers.size / visitors };
    })
    .filter((e) => e.visitors >= MIN_RATE_VISITORS || e.buyers >= 3)
    .sort((a, b) => b.rate - a.rate || b.buyers - a.buyers || a.name.localeCompare(b.name))
    .slice(0, 6);

  let peak: BuyerInsights["peak"] = null;
  times.forEach((row, w) =>
    row.forEach((n, b) => {
      if (n > 0 && (!peak || n > times[peak.weekday]![peak.block]!)) peak = { weekday: w, block: b };
    }),
  );
  const m = median(daysTaken);

  return {
    currency: input.currency,
    revenueCents,
    purchases: paid.length,
    buyers: firstPurchase.size,
    devices: shares(device, revenueCents),
    browsers: shares(browser, revenueCents),
    os: shares(os, revenueCents),
    firstVisitBuyers,
    visitsToPurchase: visits.map((count, i) => ({ label: i === 9 ? "10+" : String(i + 1), count })),
    daysToPurchase: DAY_BUCKETS.map((b, i) => ({ label: b.label, count: dayCounts[i]! })),
    medianDays: m === null ? null : Math.round(m * 10) / 10,
    sourcesByRevenue: sources.byRevenue,
    sourcesByRate: sources.byRate,
    countriesByRevenue: countries.byRevenue,
    countriesByRate: countries.byRate,
    events,
    times,
    peak,
    partial: input.partial,
  };
}

/** Reads what the insights need, in parallel where it can. Null when the period has no paid purchase. */
export async function loadBuyerInsights(
  stats: Pick<RevenueStats, "revenueSummary" | "purchases" | "eventsOfVisitors"> & Pick<StatsSource, "breakdown"> & Pick<EventStats, "eventNames">,
  siteId: string,
  range: DateRange,
  timeZone: string,
): Promise<BuyerInsights | null> {
  const [summary, rows, sources, countries, eventNames] = await Promise.all([
    stats.revenueSummary(siteId, range),
    stats.purchases(siteId, range, MAX_INSIGHT_PURCHASES + 1, 0),
    stats.breakdown(siteId, range, "source", 1000),
    stats.breakdown(siteId, range, "country", 300),
    stats.eventNames(siteId, range, 200),
  ]);
  const partial = rows.length > MAX_INSIGHT_PURCHASES;
  const purchases = rows.slice(0, MAX_INSIGHT_PURCHASES).filter((p) => p.currency === summary.currency && p.amountCents > 0);
  if (!summary.currency || purchases.length === 0) return null;
  const times = purchases.map((p) => Date.parse(p.ts));
  const events = await stats.eventsOfVisitors(
    siteId,
    [...new Set(purchases.map((p) => p.visitorId))],
    new Date(Math.min(...times) - LOOKBACK_DAYS * DAY * 1000),
    new Date(Math.max(...times) + 1),
    MAX_BUYER_EVENTS,
  );
  return buyerInsights({ currency: summary.currency, purchases, events, sources, countries, eventVisitors: eventNames, timeZone, partial });
}
