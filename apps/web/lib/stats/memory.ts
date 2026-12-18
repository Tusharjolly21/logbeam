import { rangeBucket, type DateRange } from "../range";
import type { JourneyEvent, VisitorRow } from "../journeys/types";
import { activeTimesWindow, localWeekdayHour, toActiveTimes, type ActiveHourRow, type ActiveTimes } from "./active-times";
import { isAiHost } from "./ai-sources";
import { channelOf } from "./channels";
import { sourceOf } from "./source";
import { cityKey, regionKey } from "./places";
import { ATTRIBUTION, type Dimension } from "./dimensions";
import { isDimensionFilter, isNegated, matchesFilter, narrowsViews, PROP, VISITOR, type Filter, type FilterDimension } from "./filters";
import { buildCohorts, EMPTY_SPLIT, mondayOf, retentionWindow, visitKind, isDailyId, type Cohort, type CohortCount, type ReturningSplit, type ReturningStats, type VisitKind } from "./returning";
import { fillEventSeries, fillGoalSeries, fillSeries, fillVitalsSeries } from "./series";
import { MAX_PROBLEM_GROUPS, problemKey, type ProblemGroup, type ProblemStats } from "./problems";
import { DEEP_SCROLL, scrollReport, type ScrollReport, type ScrollRow, type ScrollStats } from "./scroll";
import { score, p75, VITAL_METRICS, type VitalMetric, type VitalScore, type VitalsDimension, type VitalsPoint, type VitalsRow, type VitalsStats } from "./vitals";
import { collapseRepeats, nextSteps, topPaths, type NextSteps, type PathAnchor, type PathStats, type TopPath } from "./paths";
import { pageFlow, type PageFlow, type PageGoals, type PagePurchases, type PageStats } from "./page-flow";
import { pathPatternToRegex } from "../goals/pattern";
import type { GoalMatcher } from "../goals/types";
import { averageCompletion, funnelProgress, reachedPerStep } from "./funnel";
import { parseProps } from "./props";
import { SESSION_GAP_SECONDS, sessionize, summarizeSessions, type Engagement } from "./sessions";
import { paymentProps, payerOf, type Money, type Payer } from "../revenue/props";
import { summarizeRevenue, type RevenueGroup } from "../revenue/summary";
import { noRates, type RatesSource } from "../revenue/rates";
import { ATTRIBUTION_LOOKBACK_DAYS, BUYER_DIMENSIONS, type AttributionBy, type AttributionDetail, type AttributionRow, type BuyerDimension, type PurchaseRow, type RevenueStats, type RevenueSummary, type VisitorEvent } from "../revenue/types";
import type { AiReferralRow, AiReferralStats, ActivityStats, EngagementStats, EventDetail, EventRow, EventStats, FunnelCounts, FunnelStats, GoalDetail, GoalResult, GoalStats, Point, Row, SessionRow, SessionStats, StatsSource, Summary, VisitorListOptions, VisitorStats } from "./types";
import { DEFAULT_VISITOR_SORT, type VisitorSort } from "./visitor-sort";
import { localDayKey } from "../timezone";

/** The columns the dashboard reads. A subset of the ClickHouse events table. */
export interface StoredEvent {
  event_id: string;
  site_id: string;
  ts: string;
  type: string;
  /** "page_view" for pageviews, the event name for custom events. */
  name: string;
  host: string;
  path: string;
  referrer: string;
  /** UTM tags of the page URL, keyed "utm_source", "utm_medium"... */
  utm: Record<string, string>;
  /** ISO 3166-1 alpha-2, or "" when unknown. */
  country: string;
  /** Region and city names, "" or left out when unknown (rows written before they were recorded). */
  region?: string;
  city?: string;
  device: string;
  browser: string;
  os: string;
  visitor_id: string;
  /** Set on server-sent revenue events when the site knows the user. */
  user_id?: string;
  /** JSON object text, as stored by the collector. */
  props: string;
}

/** The larger of two texts, as ClickHouse's max() compares strings (byte order); "" when both are missing. */
const utf8 = new TextEncoder();
function maxText(a = "", b = ""): string {
  const x = utf8.encode(a);
  const y = utf8.encode(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i]! > y[i]! ? a : b;
  return x.length >= y.length ? a : b;
}

interface PaymentEvent {
  ev: StoredEvent;
  t: number;
  type: "purchase" | "refund";
  customer: string;
  amountCents: number;
  currency: string;
  orderId: string;
  charged: Money | null;
  payer: Payer | null;
}

const purchaseRow = (p: PaymentEvent): PurchaseRow => ({
  eventId: p.ev.event_id,
  visitorId: p.ev.visitor_id,
  customer: p.customer,
  ts: new Date(p.t).toISOString(),
  amountCents: p.amountCents,
  currency: p.currency,
  orderId: p.orderId,
  charged: p.charged,
  payer: p.payer,
});

/** How each dimension is read from an event. Mirrors COLUMN in clickhouse.ts. */
const READ: Record<Dimension, (ev: StoredEvent) => string> = {
  page: (ev) => ev.path,
  entry_page: (ev) => ev.path,
  exit_page: (ev) => ev.path,
  hostname: (ev) => ev.host,
  source: (ev) => sourceOf(ev.referrer, ev.host),
  channel: (ev) => channelOf({ referrer: sourceOf(ev.referrer, ev.host), utmSource: ev.utm.utm_source ?? "", utmMedium: ev.utm.utm_medium ?? "" }),
  ai_source: (ev) => sourceOf(ev.referrer, ev.host),
  utm_source: (ev) => ev.utm.utm_source ?? "",
  utm_medium: (ev) => ev.utm.utm_medium ?? "",
  utm_campaign: (ev) => ev.utm.utm_campaign ?? "",
  device: (ev) => ev.device,
  browser: (ev) => ev.browser,
  os: (ev) => ev.os,
  country: (ev) => ev.country,
  region: (ev) => regionKey(ev.country, ev.region ?? ""),
  city: (ev) => cityKey(ev.country, ev.region ?? "", ev.city ?? ""),
};

/**
 * In-memory implementation with the same counting rules as ClickHouseStats:
 * distinct event_id for pageviews, distinct visitors per day (in the range's time zone) summed over the range.
 * Used by tests and by demo mode (no ClickHouse configured).
 */
export class MemoryStats implements StatsSource, AiReferralStats, EventStats, GoalStats, FunnelStats, EngagementStats, ActivityStats, VisitorStats, SessionStats, RevenueStats, PathStats, VitalsStats, ScrollStats, PageStats, ReturningStats, ProblemStats {
  constructor(
    private readonly events: StoredEvent[],
    /** Exchange rates for revenue totals across currencies; none by default, so other currencies are only counted. */
    private readonly rates: RatesSource = noRates,
  ) {}

  private select(siteId: string, range: Pick<DateRange, "start" | "end">, type = "pageview"): StoredEvent[] {
    const s = range.start.getTime();
    const e = range.end.getTime();
    return this.events.filter((ev) => {
      const t = Date.parse(ev.ts);
      return ev.site_id === siteId && ev.type === type && t >= s && t < e;
    });
  }

  /**
   * Page views of the visits the filters pick (`visits`), and those narrowed by the
   * event-dimension filters (`views`). Mirrors inVisits / inViews in clickhouse.ts.
   */
  private filtered(siteId: string, range: DateRange, filters: readonly Filter[]): { visits: StoredEvent[]; views: StoredEvent[]; keep: (ev: StoredEvent) => boolean } {
    const all = this.select(siteId, range);
    if (filters.length === 0) return { visits: all, views: all, keep: () => true };
    const chosen = new Set<string>();
    const visit = visitKey(range.timeZone);
    const dims = filters.filter(isDimensionFilter);
    const props = filters.filter((f) => f.dimension === PROP);
    const kinds = filters.filter((f) => f.dimension === VISITOR);
    // Mirrors the visit kind join in clickhouse.ts: only worked out when a visitor filter asks for it.
    const kindOf = kinds.length ? this.visitKinds(siteId, range) : null;
    for (const [key, evs] of groupBy(all, visit)) {
      if (!dims.every((f) => visitMatches(evs, f))) continue;
      if (kindOf && !kinds.every((f) => matchesFilter(kindOf(evs[0]!), f))) continue;
      chosen.add(key);
    }
    if (props.length) {
      // Property filters look at every event of the visit, custom events included. Mirrors propVisitCondition in clickhouse.ts.
      const withEvents = groupBy([...all, ...this.select(siteId, range, "event")], visit);
      for (const key of [...chosen]) if (!props.every((f) => propVisitMatches(withEvents.get(key) ?? [], f))) chosen.delete(key);
    }
    const keep = (ev: StoredEvent) => chosen.has(visit(ev));
    const visits = all.filter(keep);
    const narrow = dims.filter(narrowsViews);
    return { visits, views: visits.filter((ev) => narrow.every((f) => matchesFilter(READ[f.dimension as Dimension](ev), f))), keep };
  }

  /**
   * The kind of the visit a page view belongs to (see returning.ts). A visitor's first day is their earliest page
   * view on the site before the range ends, at any time before it. Mirrors visitKinds in clickhouse.ts.
   */
  private visitKinds(siteId: string, range: DateRange): (ev: StoredEvent) => VisitKind {
    const firstDay = this.firstDays(siteId, range.end, range.timeZone, (day) => day);
    return (ev) => visitKind(ev.visitor_id, localDayKey(ev.ts, range.timeZone), firstDay.get(ev.visitor_id)!);
  }

  /** Each visitor's first local day with a page view before `end` (mapped by `as`), for remembered and daily ids alike. */
  private firstDays(siteId: string, end: Date, timeZone: string, as: (day: string) => string): Map<string, string> {
    const first = new Map<string, string>();
    for (const ev of this.select(siteId, { start: new Date(0), end })) {
      const day = as(localDayKey(ev.ts, timeZone));
      const seen = first.get(ev.visitor_id);
      if (seen === undefined || day < seen) first.set(ev.visitor_id, day);
    }
    return first;
  }

  async returningSplit(siteId: string, range: DateRange, filters: readonly Filter[] = []): Promise<ReturningSplit> {
    const kindOf = this.visitKinds(siteId, range);
    const out: ReturningSplit = { ...EMPTY_SPLIT };
    for (const evs of groupBy(this.filtered(siteId, range, filters).visits, visitKey(range.timeZone)).values()) out[kindOf(evs[0]!)] += 1;
    return out;
  }

  async weeklyRetention(siteId: string, weeks: number, now: Date, timeZone: string): Promise<Cohort[]> {
    const window = retentionWindow(now, timeZone, weeks);
    const firstWeek = this.firstDays(siteId, now, timeZone, mondayOf);
    const active = new Map<string, Set<string>>();
    for (const ev of this.select(siteId, { start: window.start, end: now })) {
      if (isDailyId(ev.visitor_id)) continue;
      const key = `${firstWeek.get(ev.visitor_id)}|${mondayOf(localDayKey(ev.ts, timeZone))}`;
      const ids = active.get(key) ?? new Set<string>();
      ids.add(ev.visitor_id);
      active.set(key, ids);
    }
    const counts: CohortCount[] = [...active].map(([key, ids]) => {
      const [first, week] = key.split("|") as [string, string];
      return { firstWeek: first, week, visitors: ids.size };
    });
    return buildCohorts(window.weeks, counts);
  }

  private customEvents(siteId: string, range: DateRange, name: string): StoredEvent[] {
    return this.select(siteId, range, "event").filter((ev) => ev.name === name);
  }

  async summary(siteId: string, range: DateRange, filters: readonly Filter[] = []): Promise<Summary> {
    return count(this.filtered(siteId, range, filters).views, range.timeZone);
  }

  async series(siteId: string, range: DateRange, now: Date = new Date(), filters: readonly Filter[] = []): Promise<Point[]> {
    const groups = groupBy(this.filtered(siteId, range, filters).views, (ev) => new Date(rangeBucket(Date.parse(ev.ts), range)).toISOString());
    const points = [...groups].map(([t, evs]) => ({ t, ...count(evs, range.timeZone) }));
    return fillSeries(range, points, now);
  }

  async breakdown(siteId: string, range: DateRange, dimension: Dimension, limit: number, filters: readonly Filter[] = []): Promise<Row[]> {
    const read = READ[dimension];
    const { visits, views } = this.filtered(siteId, range, filters);
    const attribution = ATTRIBUTION[dimension];
    if (attribution === "event") return rank(byEvent(views, read, range.timeZone), limit);
    const rows = byVisitDay(visits, read, attribution === "entry" ? "first" : "last", range.timeZone);
    return rank(dimension === "ai_source" ? rows.filter((r) => isAiHost(r.key)) : rows, limit);
  }

  async aiReferrals(siteId: string, range: DateRange, limit: number): Promise<AiReferralRow[]> {
    const rows = new Map<string, AiReferralRow>();
    for (const evs of groupBy(this.select(siteId, range, "pageview"), visitKey(range.timeZone)).values()) {
      const entry = pickView(evs, "first");
      const host = READ.source(entry);
      if (host === "" || !isAiHost(host)) continue;
      const key = `${host}\u0000${entry.path}`;
      const row = rows.get(key) ?? { host, path: entry.path, visitors: 0, pageviews: 0 };
      row.visitors += 1;
      row.pageviews += new Set(evs.map((e) => e.event_id)).size;
      rows.set(key, row);
    }
    return [...rows.values()].sort((a, b) => b.visitors - a.visitors || b.pageviews - a.pageviews || compare(a.host, b.host) || compare(a.path, b.path)).slice(0, limit);
  }

  async engagement(siteId: string, range: DateRange, filters: readonly Filter[] = []): Promise<Engagement> {
    const { keep } = this.filtered(siteId, range, filters);
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")].filter(keep);
    const sessions = [...groupBy(events, visitKey(range.timeZone)).values()].flatMap((day) =>
      sessionize(day.map((ev) => ({ id: ev.event_id, t: Date.parse(ev.ts), kind: ev.type === "event" ? "event" : "pageview" }))),
    );
    return summarizeSessions(sessions);
  }

  async activeTimes(siteId: string, now: Date, timeZone: string): Promise<ActiveTimes> {
    const window = activeTimesWindow(now, timeZone);
    const range = { preset: "custom" as const, start: window.start, end: window.end, interval: "day" as const };
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    // Unique visitors per weekday, hour and local date, summed over the dates.
    const perHour = new Map<string, { weekday: number; hour: number; visitors: Set<string> }>();
    for (const ev of events) {
      const { weekday, hour, date } = localWeekdayHour(new Date(ev.ts), timeZone);
      const key = `${date}|${hour}`;
      const slot = perHour.get(key) ?? { weekday, hour, visitors: new Set<string>() };
      slot.visitors.add(ev.visitor_id);
      perHour.set(key, slot);
    }
    const sums = new Map<string, ActiveHourRow>();
    for (const { weekday, hour, visitors } of perHour.values()) {
      const key = `${weekday}|${hour}`;
      const row = sums.get(key) ?? { weekday, hour, visitors: 0 };
      row.visitors += visitors.size;
      sums.set(key, row);
    }
    return toActiveTimes(window, [...sums.values()]);
  }

  async visitors(siteId: string, range: DateRange, limit: number, offset: number, { goal, sort = DEFAULT_VISITOR_SORT }: VisitorListOptions = {}): Promise<VisitorRow[]> {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    const converted = goal ? goalPredicate(goal) : null;
    const groups = [...groupBy(events, (ev) => ev.visitor_id)].filter(([, evs]) => !converted || evs.some(converted));
    const rows = groups.map(([visitorId, evs]): VisitorRow => {
      const sorted = [...evs].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
      const first = sorted[0]!;
      const entry = sorted.find((e) => e.type === "pageview");
      return {
        visitorId,
        firstSeen: new Date(first.ts).toISOString(),
        lastSeen: new Date(sorted[sorted.length - 1]!.ts).toISOString(),
        pageviews: new Set(sorted.filter((e) => e.type === "pageview").map((e) => e.event_id)).size,
        events: new Set(sorted.filter((e) => e.type === "event").map((e) => e.event_id)).size,
        entryPath: entry?.path ?? "",
        entryReferrer: entry ? READ.source(entry) : "",
        country: latest(sorted, (e) => e.country),
        device: latest(sorted, (e) => e.device),
        browser: latest(sorted, (e) => e.browser),
        os: latest(sorted, (e) => e.os),
      };
    });
    rows.sort((a, b) => VISITOR_ORDER[sort](a, b) || Date.parse(b.lastSeen) - Date.parse(a.lastSeen) || compare(a.visitorId, b.visitorId));
    return rows.slice(offset, offset + limit);
  }

  async sessions(siteId: string, range: DateRange, limit: number, offset: number, visitorId?: string): Promise<SessionRow[]> {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")].filter((e) => visitorId === undefined || e.visitor_id === visitorId);
    const rows = [...groupBy(events, visitKey(range.timeZone)).values()].flatMap((visit) => splitSessions(visit).map(sessionRow));
    rows.sort((a, b) => compare(b.start, a.start) || compare(a.visitorId, b.visitorId));
    return rows.slice(offset, offset + limit);
  }

  async visitorEvents(siteId: string, visitorId: string, from: Date, to: Date, limit: number): Promise<JourneyEvent[]> {
    const range = { preset: "custom" as const, start: from, end: to, interval: "day" as const };
    return [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")]
      .filter((ev) => ev.visitor_id === visitorId)
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts) || compare(a.event_id, b.event_id))
      .slice(0, limit)
      .map((ev) => ({
        id: ev.event_id,
        ts: new Date(ev.ts).toISOString(),
        type: ev.type === "event" ? "event" : "pageview",
        name: ev.name,
        host: ev.host,
        path: ev.path,
        referrer: ev.referrer,
        country: ev.country,
        device: ev.device,
        browser: ev.browser,
        os: ev.os,
        props: parseProps(ev.props),
      }));
  }

  /** Purchases and refunds in the range, retried deliveries (same event_id) collapsed. */
  private payments(siteId: string, range: Pick<DateRange, "start" | "end">, type?: "purchase" | "refund"): PaymentEvent[] {
    const seen = new Map<string, PaymentEvent>();
    for (const type_ of type ? [type] : (["purchase", "refund"] as const)) {
      for (const ev of this.select(siteId, range, type_)) {
        const prior = seen.get(ev.event_id);
        const ts = Date.parse(ev.ts);
        const read = paymentProps(ev.props);
        // Who paid is the largest name and email of any copy, like max() in paymentRows: a webhook sent again with them fills an older copy.
        const payer = prior ? payerOf(maxText(prior.payer?.name, read.payer?.name), maxText(prior.payer?.email, read.payer?.email)) : read.payer;
        if (prior && prior.t >= ts) {
          prior.payer = payer;
          // A copy that says what the payment is worth in the merchant's currency wins, like argMax by has_base in paymentRows.
          if (!prior.charged && read.charged) Object.assign(prior, { amountCents: read.amountCents, currency: read.currency, charged: read.charged });
          continue;
        }
        const keep = prior?.charged && !read.charged ? { amountCents: prior.amountCents, currency: prior.currency, charged: prior.charged } : {};
        seen.set(ev.event_id, { ev, t: ts, type: type_, customer: ev.user_id || ev.visitor_id, ...read, ...keep, payer });
      }
    }
    return [...seen.values()];
  }

  async revenueSummary(siteId: string, range: DateRange): Promise<RevenueSummary> {
    const groups = new Map<string, { group: RevenueGroup; customers: Set<string> }>();
    for (const p of this.payments(siteId, range)) {
      const key = `${p.currency}|${p.type}`;
      const entry = groups.get(key) ?? { group: { currency: p.currency, type: p.type, events: 0, cents: 0, payingCustomers: 0 }, customers: new Set<string>() };
      entry.group.events += 1;
      entry.group.cents += p.amountCents;
      if (p.type === "purchase" && p.amountCents > 0) entry.customers.add(p.customer);
      groups.set(key, entry);
    }
    return summarizeRevenue([...groups.values()].map(({ group, customers }) => ({ ...group, payingCustomers: customers.size })), await this.rates());
  }

  async purchases(siteId: string, range: DateRange, limit: number, offset: number): Promise<PurchaseRow[]> {
    return this.payments(siteId, range, "purchase")
      .sort((a, b) => b.t - a.t || compare(b.ev.event_id, a.ev.event_id))
      .slice(offset, offset + limit)
      .map(purchaseRow);
  }

  async visitorPurchases(siteId: string, visitorId: string, from: Date, to: Date, limit: number): Promise<PurchaseRow[]> {
    return this.payments(siteId, { start: from, end: to }, "purchase")
      .filter((p) => p.ev.visitor_id === visitorId)
      .sort((a, b) => a.t - b.t || compare(a.ev.event_id, b.ev.event_id))
      .slice(0, limit)
      .map(purchaseRow);
  }

  /**
   * The range's payments in `currency`, each with its touch: the visitor's first page view in the
   * look-back window up to the range's end, or null when there is none or it came after the payment.
   */
  private touchedPayments(siteId: string, range: DateRange, currency: string): { p: PaymentEvent; touch: StoredEvent | null }[] {
    const lookback = new Date(range.start.getTime() - ATTRIBUTION_LOOKBACK_DAYS * 86_400_000);
    const window = { preset: "custom" as const, start: lookback, end: range.end, interval: "day" as const };
    const first = new Map<string, { t: number; ev: StoredEvent }>();
    for (const ev of this.select(siteId, window)) {
      const t = Date.parse(ev.ts);
      const prior = first.get(ev.visitor_id);
      if (!prior || t < prior.t) first.set(ev.visitor_id, { t, ev });
    }
    return this.payments(siteId, range)
      .filter((p) => p.currency === currency)
      .map((p) => {
        const touch = first.get(p.ev.visitor_id);
        return { p, touch: touch && touch.t <= p.t ? touch.ev : null };
      });
  }

  async attribution(siteId: string, range: DateRange, by: AttributionBy, currency: string, limit: number): Promise<AttributionRow[]> {
    const read = TOUCH_READ[by];
    const rows = new RevenueRows();
    for (const { p, touch } of this.touchedPayments(siteId, range, currency)) rows.add(touch ? read(touch) : "", p);
    return rows.ranked(limit);
  }

  async attributionDetail(siteId: string, range: DateRange, by: AttributionBy, key: string, currency: string, limit: number): Promise<AttributionDetail> {
    const read = TOUCH_READ[by];
    const total = new RevenueRows();
    const per = Object.fromEntries(BUYER_DIMENSIONS.map((d) => [d, new RevenueRows()])) as Record<BuyerDimension, RevenueRows>;
    for (const { p, touch } of this.touchedPayments(siteId, range, currency)) {
      if ((touch ? read(touch) : "") !== key) continue;
      total.add(key, p);
      for (const d of BUYER_DIMENSIONS) per[d].add(touch ? BUYER_READ[d](touch) : "", p);
    }
    return {
      total: total.ranked(1)[0] ?? { key, revenueCents: 0, purchases: 0, customers: 0 },
      breakdowns: Object.fromEntries(BUYER_DIMENSIONS.map((d) => [d, per[d].ranked(limit)])) as Record<BuyerDimension, AttributionRow[]>,
    };
  }

  async eventsOfVisitors(siteId: string, visitorIds: readonly string[], from: Date, to: Date, limit: number): Promise<VisitorEvent[]> {
    const wanted = new Set(visitorIds);
    const range = { preset: "custom" as const, start: from, end: to, interval: "day" as const };
    return [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")]
      .filter((ev) => wanted.has(ev.visitor_id))
      .sort((a, b) => compare(a.visitor_id, b.visitor_id) || Date.parse(a.ts) - Date.parse(b.ts) || compare(a.event_id, b.event_id))
      .slice(0, limit)
      .map((ev) => ({
        visitorId: ev.visitor_id,
        id: ev.event_id,
        ts: new Date(ev.ts).toISOString(),
        type: ev.type === "event" ? "event" : "pageview",
        name: ev.name,
        host: ev.host,
        path: ev.path,
        referrer: ev.referrer,
        country: ev.country,
        device: ev.device,
        browser: ev.browser,
        os: ev.os,
        props: parseProps(ev.props),
      }));
  }

  async goalConversions(siteId: string, range: DateRange, goals: readonly GoalMatcher[]): Promise<GoalResult[]> {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    return goals.map((goal) => {
      const { pageviews, visitors } = count(events.filter(goalPredicate(goal)), range.timeZone);
      return { visitors, conversions: pageviews };
    });
  }

  async scrollDepth(siteId: string, range: DateRange, limit: number): Promise<ScrollReport> {
    const seen = new Set<string>();
    const pages = this.select(siteId, range, "scroll")
      .filter((ev) => !seen.has(ev.event_id) && seen.add(ev.event_id))
      .map((ev) => ({ path: ev.path, depth: Number(parseProps(ev.props).depth) }))
      .filter((p) => Number.isInteger(p.depth));
    return scrollReport(pages, limit);
  }

  async problemGroups(siteId: string, range: DateRange): Promise<ProblemGroup[]> {
    const seen = new Set<string>();
    const groups = new Map<string, ProblemGroup & { who: Set<string> }>();
    for (const ev of this.select(siteId, range, "problem")) {
      if (seen.has(ev.event_id)) continue;
      seen.add(ev.event_id);
      const { key, detail, clicks } = problemKey(ev.name, parseProps(ev.props));
      const id = [ev.name, ev.path, key, detail].join("\u0000");
      const g = groups.get(id) ?? { name: ev.name, path: ev.path, key, detail, count: 0, visitors: 0, clicks: 0, last: "", who: new Set<string>() };
      g.count += 1;
      g.clicks += clicks;
      g.who.add(ev.visitor_id);
      const last = new Date(ev.ts).toISOString().replace(/\.\d{3}Z$/, "Z");
      if (last > g.last) g.last = last;
      groups.set(id, g);
    }
    return [...groups.values()]
      .map(({ who, ...g }) => ({ ...g, visitors: who.size }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_PROBLEM_GROUPS);
  }

  /** Vitals events in range, each once, with their metrics parsed. */
  private vitals(siteId: string, range: DateRange): { ev: StoredEvent; m: Partial<Record<VitalMetric, number>> }[] {
    const seen = new Set<string>();
    return this.select(siteId, range, "vitals")
      .filter((ev) => !seen.has(ev.event_id) && seen.add(ev.event_id))
      .map((ev) => {
        const props = parseProps(ev.props);
        const m: Partial<Record<VitalMetric, number>> = {};
        for (const k of VITAL_METRICS) if (typeof props[k] === "number") m[k] = props[k] as number;
        return { ev, m };
      });
  }

  async vitalsSummary(siteId: string, range: DateRange): Promise<Record<VitalMetric, VitalScore>> {
    const rows = this.vitals(siteId, range);
    return Object.fromEntries(VITAL_METRICS.map((k) => [k, score(k, rows.flatMap((r) => (r.m[k] === undefined ? [] : [r.m[k]!])))])) as Record<VitalMetric, VitalScore>;
  }

  async vitalsSeries(siteId: string, range: DateRange, metric: VitalMetric, now: Date = new Date()): Promise<VitalsPoint[]> {
    const rows = this.vitals(siteId, range).filter((r) => r.m[metric] !== undefined);
    const byBucket = groupBy(rows, (r) => new Date(rangeBucket(Date.parse(r.ev.ts), range)).toISOString());
    const points = [...byBucket].map(([t, rs]) => ({ t, p75: p75(rs.map((r) => r.m[metric]!)), samples: rs.length }));
    return fillVitalsSeries(range, points, now);
  }

  async vitalsBreakdown(siteId: string, range: DateRange, dimension: VitalsDimension, metric: VitalMetric, limit: number): Promise<VitalsRow[]> {
    const read = { page: (e: StoredEvent) => e.path, device: (e: StoredEvent) => e.device, browser: (e: StoredEvent) => e.browser, country: (e: StoredEvent) => e.country }[dimension];
    const rows = this.vitals(siteId, range).filter((r) => r.m[metric] !== undefined);
    return [...groupBy(rows, (r) => read(r.ev))]
      .map(([key, rs]) => ({ key, ...score(metric, rs.map((r) => r.m[metric]!)) }))
      .sort((a, b) => b.samples - a.samples || compare(a.key, b.key))
      .slice(0, limit);
  }

  /** Each session's page path (paths.ts), from the same sessions as `sessions`. */
  private sessionPaths(siteId: string, range: DateRange): string[][] {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    return [...groupBy(events, visitKey(range.timeZone)).values()].flatMap((visit) =>
      splitSessions(visit).map((evs) => collapseRepeats(evs.filter((e) => e.type === "pageview").map((e) => e.path))),
    );
  }

  async nextSteps(siteId: string, range: DateRange, prefix: readonly string[], anchor: PathAnchor, limit: number): Promise<NextSteps> {
    return nextSteps(this.sessionPaths(siteId, range), prefix, anchor, limit);
  }

  async topPaths(siteId: string, range: DateRange, steps: number, limit: number): Promise<{ total: number; rows: TopPath[] }> {
    return topPaths(this.sessionPaths(siteId, range), steps, limit);
  }

  async pageFlow(siteId: string, range: DateRange, path: string, limit: number): Promise<PageFlow> {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    const sessions = [...groupBy(events, visitKey(range.timeZone)).values()].flatMap((visit) =>
      splitSessions(visit).map((evs) => evs.filter((e) => e.type === "pageview").map((e) => ({ t: Date.parse(e.ts), path: e.path }))),
    );
    return pageFlow(sessions, path, limit);
  }

  async pageScroll(siteId: string, range: DateRange, path: string): Promise<Omit<ScrollRow, "key">> {
    const seen = new Set<string>();
    const out = { views: 0, total: 0, deep: 0 };
    for (const ev of this.select(siteId, range, "scroll")) {
      if (seen.has(ev.event_id) || !seen.add(ev.event_id) || ev.path !== path) continue;
      const depth = Number(parseProps(ev.props).depth);
      if (!Number.isInteger(depth)) continue;
      out.views += 1;
      out.total += depth;
      if (depth >= DEEP_SCROLL) out.deep += 1;
    }
    return out;
  }

  async pageGoals(siteId: string, range: DateRange, path: string, goals: readonly GoalMatcher[]): Promise<PageGoals> {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    const tests = goals.map(goalPredicate);
    const reached = goals.map(() => 0);
    let visits = 0;
    for (const evs of groupBy(events, visitKey(range.timeZone)).values()) {
      const views = evs.filter((e) => e.type === "pageview" && e.path === path).map((e) => Date.parse(e.ts));
      if (views.length === 0) continue;
      visits += 1;
      const seen = Math.min(...views);
      tests.forEach((test, i) => {
        if (evs.some((e) => test(e) && Date.parse(e.ts) >= seen)) reached[i]! += 1;
      });
    }
    return { visits, reached };
  }

  async pagePurchases(siteId: string, range: DateRange, path: string, currency: string): Promise<PagePurchases> {
    const lookback = new Date(range.start.getTime() - ATTRIBUTION_LOOKBACK_DAYS * 86_400_000);
    const firstView = new Map<string, number>();
    for (const ev of this.select(siteId, { start: lookback, end: range.end })) {
      if (ev.path !== path) continue;
      const t = Date.parse(ev.ts);
      firstView.set(ev.visitor_id, Math.min(t, firstView.get(ev.visitor_id) ?? t));
    }
    const bought = this.payments(siteId, range, "purchase").filter((p) => p.currency === currency && (firstView.get(p.ev.visitor_id) ?? Infinity) <= p.t);
    return {
      purchases: bought.length,
      buyers: new Set(bought.filter((p) => p.amountCents > 0).map((p) => p.customer)).size,
      revenueCents: bought.reduce((sum, p) => sum + p.amountCents, 0),
    };
  }

  async goalDetail(siteId: string, range: DateRange, goal: GoalMatcher, limit: number, now: Date = new Date()): Promise<GoalDetail> {
    const tz = range.timeZone;
    const views = this.select(siteId, range);
    const hits = [...views, ...this.select(siteId, range, "event")].filter(goalPredicate(goal));
    const totals = count(hits, tz);
    const perBucket = groupBy(hits, (ev) => new Date(rangeBucket(Date.parse(ev.ts), range)).toISOString());
    const visitKeyOf = visitKey(tz);
    // Visits (visitor-days) that converted, under the source of their first page view. Mirrors the ClickHouse query.
    const visitViews = groupBy(views, visitKeyOf);
    const sources = new Map<string, EventRow>();
    for (const [key, evs] of groupBy(hits, visitKeyOf)) {
      const first = visitViews.get(key);
      const src = first ? READ.source(pickView(first, "first")) : "";
      const row = sources.get(src) ?? { key: src, events: 0, visitors: 0 };
      row.visitors += 1;
      row.events += new Set(evs.map((e) => e.event_id)).size;
      sources.set(src, row);
    }
    return {
      visitors: totals.visitors,
      conversions: totals.pageviews,
      series: fillGoalSeries(
        range,
        [...perBucket].map(([t, evs]) => {
          const c = count(evs, tz);
          return { t, visitors: c.visitors, conversions: c.pageviews };
        }),
        now,
      ),
      pages: rankEvents(eventRows(hits, (ev) => ev.path, tz), limit),
      sources: rankEvents([...sources.values()], limit),
      devices: rankEvents(eventRows(hits, (ev) => ev.device, tz), limit),
      countries: rankEvents(eventRows(hits, (ev) => ev.country, tz), limit),
    };
  }

  async funnel(siteId: string, range: DateRange, steps: readonly GoalMatcher[], windowDays = 1): Promise<FunnelCounts> {
    if (steps.length === 0) return { reached: [], avgCompletionMs: null };
    const matches = steps.map(goalPredicate);
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    const levels = new Map<number, number>();
    const times: number[] = [];
    // One day keeps the old per-visitor-day rule; longer windows follow a visitor across days.
    const key = windowDays <= 1 ? visitKey(range.timeZone) : (ev: StoredEvent) => ev.visitor_id;
    for (const group of groupBy(events, key).values()) {
      // Same order as the SQL: time, then event id, so ties break the same way in both adapters.
      const timeline = group.map((ev) => ({ ev, t: Date.parse(ev.ts) })).sort((a, b) => a.t - b.t || compare(a.ev.event_id, b.ev.event_id));
      const p = funnelProgress(timeline, (x) => x.t, matches.map((m) => (x: { ev: StoredEvent }) => m(x.ev)), Math.max(1, Math.round(windowDays)) * 86_400_000);
      if (p.level > 0) levels.set(p.level, (levels.get(p.level) ?? 0) + 1);
      if (p.completionMs !== null) times.push(p.completionMs);
    }
    return { reached: reachedPerStep(steps.length, levels), avgCompletionMs: averageCompletion(times) };
  }

  async eventNames(siteId: string, range: DateRange, limit: number): Promise<EventRow[]> {
    return rankEvents(eventRows(this.select(siteId, range, "event"), (ev) => ev.name, range.timeZone), limit);
  }

  async eventPropertyKeys(siteId: string, range: DateRange, name: string, limit: number): Promise<string[]> {
    const counts = new Map<string, number>();
    for (const ev of this.customEvents(siteId, range, name)) for (const k of Object.keys(parseProps(ev.props))) counts.set(k, (counts.get(k) ?? 0) + 1);
    return [...counts]
      .sort(([a, x], [b, y]) => y - x || compare(a, b))
      .slice(0, limit)
      .map(([k]) => k);
  }

  async eventProperty(siteId: string, range: DateRange, name: string, prop: string, limit: number): Promise<EventRow[]> {
    return rankEvents(eventRows(this.customEvents(siteId, range, name), (ev) => propValue(ev.props, prop), range.timeZone), limit);
  }

  async eventDetail(siteId: string, range: DateRange, name: string, limit: number, recentLimit: number, now: Date = new Date()): Promise<EventDetail> {
    const events = this.customEvents(siteId, range, name);
    const tz = range.timeZone;
    const totals = count(events, tz);
    const perBucket = groupBy(events, (ev) => new Date(rangeBucket(Date.parse(ev.ts), range)).toISOString());
    const visitKeyOf = visitKey(tz);
    // Visits (visitor-days) with the event, under the source of their first page view. Mirrors the ClickHouse query.
    const views = groupBy(this.select(siteId, range), visitKeyOf);
    const sources = new Map<string, EventRow>();
    for (const [key, evs] of groupBy(events, visitKeyOf)) {
      const visitViews = views.get(key);
      const src = visitViews ? READ.source(pickView(visitViews, "first")) : "";
      const row = sources.get(src) ?? { key: src, events: 0, visitors: 0 };
      row.visitors += 1;
      row.events += new Set(evs.map((e) => e.event_id)).size;
      sources.set(src, row);
    }
    const seen = new Set<string>();
    const recent = [...events]
      .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts) || compare(a.event_id, b.event_id))
      .filter((e) => !seen.has(e.event_id) && seen.add(e.event_id))
      .slice(0, recentLimit)
      .map((e) => ({ id: e.event_id, ts: new Date(Date.parse(e.ts)).toISOString(), visitorId: e.visitor_id, path: e.path, props: parseProps(e.props) }));
    return {
      events: totals.pageviews,
      visitors: totals.visitors,
      series: fillEventSeries(range, [...perBucket].map(([t, evs]) => ({ t, events: new Set(evs.map((e) => e.event_id)).size })), now),
      pages: rankEvents(eventRows(events, (ev) => ev.path, tz), limit),
      sources: rankEvents([...sources.values()], limit),
      devices: rankEvents(eventRows(events, (ev) => ev.device, tz), limit),
      countries: rankEvents(eventRows(events, (ev) => ev.country, tz), limit),
      recent,
    };
  }
}

/** A visit: one visitor's events on one calendar day in `tz`. */
const visitKey = (tz: string) => (ev: StoredEvent) => `${localDayKey(ev.ts, tz)}|${ev.visitor_id}`;

/** Earliest or latest page view of a visit; on equal times the first one in the list wins. */
function pickView(evs: StoredEvent[], which: "first" | "last"): StoredEvent {
  return evs.reduce((a, b) => (which === "first" ? Date.parse(b.ts) < Date.parse(a.ts) : Date.parse(b.ts) > Date.parse(a.ts)) ? b : a);
}

/** Mirrors visitCondition in clickhouse.ts. */
/** A visit meets a property filter when one of its events has the value; the negated operators when none has it. */
function propVisitMatches(evs: StoredEvent[], f: Filter): boolean {
  const positive: Filter = { ...f, op: f.op === "is_not" ? "is" : f.op === "not_contains" ? "contains" : (f.op ?? "is") };
  const any = evs.some((ev) => matchesFilter(propValue(ev.props, f.property ?? ""), positive));
  return isNegated(f.op) ? !any : any;
}

function visitMatches(evs: StoredEvent[], f: Filter & { dimension: FilterDimension }): boolean {
  const read = READ[f.dimension];
  switch (ATTRIBUTION[f.dimension]) {
    case "entry":
      return matchesFilter(read(pickView(evs, "first")), f);
    case "exit":
      return matchesFilter(read(pickView(evs, "last")), f);
    default:
      return evs.some((ev) => matchesFilter(read(ev), f));
  }
}

/** One visit's events split into sessions, like `sessionize`: retries dropped, time order, new session after a 30 minute gap. */
function splitSessions(visit: StoredEvent[]): StoredEvent[][] {
  const seen = new Set<string>();
  const sorted = visit.filter((e) => !seen.has(e.event_id) && seen.add(e.event_id)).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts) || compare(a.event_id, b.event_id));
  const out: StoredEvent[][] = [];
  let last = -Infinity;
  for (const e of sorted) {
    const t = Date.parse(e.ts);
    if (out.length === 0 || (t - last) / 1000 > SESSION_GAP_SECONDS) out.push([]);
    out.at(-1)!.push(e);
    last = t;
  }
  return out;
}

/** Mirrors ClickHouseStats.sessions. */
function sessionRow(evs: StoredEvent[]): SessionRow {
  const views = evs.filter((e) => e.type === "pageview");
  const first = evs[0]!;
  const entry = views[0];
  const start = Date.parse(first.ts);
  const end = Date.parse(evs.at(-1)!.ts);
  return {
    visitorId: first.visitor_id,
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    durationSeconds: Math.floor((end - start) / 1000),
    pageviews: views.length,
    events: evs.length - views.length,
    entryPath: entry?.path ?? "",
    exitPath: views.at(-1)?.path ?? "",
    source: entry ? READ.source(entry) : "",
    utmSource: entry?.utm.utm_source ?? "",
    utmMedium: entry?.utm.utm_medium ?? "",
    utmCampaign: entry?.utm.utm_campaign ?? "",
    country: first.country,
    device: first.device,
    browser: first.browser,
    os: first.os,
  };
}

/** Each page view grouped by its own value. */
function byEvent(events: StoredEvent[], read: (ev: StoredEvent) => string, tz: string): Row[] {
  return [...groupBy(events, read)].map(([key, evs]) => ({ key, ...count(evs, tz) }));
}

/** Each visitor-day grouped by the value on its first or last page view. */
function byVisitDay(events: StoredEvent[], read: (ev: StoredEvent) => string, which: "first" | "last", tz: string): Row[] {
  const totals = new Map<string, Row>();
  for (const evs of groupBy(events, visitKey(tz)).values()) {
    const key = read(pickView(evs, which));
    const row = totals.get(key) ?? { key, pageviews: 0, visitors: 0 };
    row.visitors += 1;
    row.pageviews += new Set(evs.map((e) => e.event_id)).size;
    totals.set(key, row);
  }
  return [...totals.values()];
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The value of a first touch that revenue is attributed to. Mirrors TOUCH in clickhouse.ts. */
const TOUCH_READ: Record<AttributionBy, (ev: StoredEvent) => string> = {
  source: READ.source,
  landing: (ev) => ev.path,
  campaign: READ.utm_campaign,
};

/** How a buyer dimension is read from the first touch. Mirrors BUYER_COLUMN in clickhouse.ts. */
const BUYER_READ: Record<BuyerDimension, (ev: StoredEvent) => string> = {
  source: READ.source,
  landing: (ev) => ev.path,
  country: READ.country,
  device: READ.device,
  browser: READ.browser,
  os: READ.os,
};

/** Net revenue, purchases and paying customers per key. Refunds subtract and count as nothing else. */
class RevenueRows {
  private readonly rows = new Map<string, { revenue: number; purchases: number; customers: Set<string> }>();

  add(key: string, p: PaymentEvent): void {
    const row = this.rows.get(key) ?? { revenue: 0, purchases: 0, customers: new Set<string>() };
    row.revenue += p.type === "refund" ? -p.amountCents : p.amountCents;
    if (p.type === "purchase") {
      row.purchases += 1;
      if (p.amountCents > 0) row.customers.add(p.customer);
    }
    this.rows.set(key, row);
  }

  /** Most revenue first, then most purchases, then key. */
  ranked(limit: number): AttributionRow[] {
    return [...this.rows]
      .map(([key, r]) => ({ key, revenueCents: r.revenue, purchases: r.purchases, customers: r.customers.size }))
      .sort((a, b) => b.revenueCents - a.revenueCents || b.purchases - a.purchases || compare(a.key, b.key))
      .slice(0, limit);
  }
}

/** The latest non-empty value of a field across oldest-first events, or "": where the visitor is now. */
function latest(oldestFirst: readonly StoredEvent[], pick: (e: StoredEvent) => string): string {
  for (let i = oldestFirst.length - 1; i >= 0; i--) {
    const value = pick(oldestFirst[i]!);
    if (value) return value;
  }
  return "";
}

/** Leading comparison per visitor sort, mirroring VISITOR_ORDER in clickhouse.ts. Ties fall to last activity, then id. */
const VISITOR_ORDER: Record<VisitorSort, (a: VisitorRow, b: VisitorRow) => number> = {
  recent: () => 0,
  new: (a, b) => Date.parse(b.firstSeen) - Date.parse(a.firstSeen),
  pageviews: (a, b) => b.pageviews - a.pageviews,
  events: (a, b) => b.events - a.events,
};

function rank(rows: Row[], limit: number): Row[] {
  rows.sort((a, b) => b.visitors - a.visitors || b.pageviews - a.pageviews || compare(a.key, b.key));
  return rows.slice(0, limit);
}

function rankEvents(rows: EventRow[], limit: number): EventRow[] {
  rows.sort((a, b) => b.visitors - a.visitors || b.events - a.events || compare(a.key, b.key));
  return rows.slice(0, limit);
}

function eventRows(events: StoredEvent[], key: (ev: StoredEvent) => string, tz: string): EventRow[] {
  return [...groupBy(events, key)].map(([k, evs]) => {
    const { pageviews, visitors } = count(evs, tz);
    return { key: k, events: pageviews, visitors };
  });
}

/** Mirrors goalCondition in clickhouse.ts. */
export function goalPredicate(goal: GoalMatcher): (ev: StoredEvent) => boolean {
  if (goal.kind === "event") return (ev) => ev.type === "event" && ev.name === goal.match;
  const re = new RegExp(pathPatternToRegex(goal.match));
  return (ev) => ev.type === "pageview" && re.test(ev.path);
}

/** Mirrors PROP_VALUE in clickhouse.ts. */
function propValue(text: string, prop: string): string {
  const props = parseProps(text);
  if (!Object.hasOwn(props, prop)) return "";
  const v = props[prop];
  return typeof v === "string" ? v : JSON.stringify(v);
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const list = m.get(k);
    if (list) list.push(it);
    else m.set(k, [it]);
  }
  return m;
}

/** Distinct events, and distinct visitors per calendar day in `tz` summed over the days. */
function count(evs: StoredEvent[], tz: string): Summary {
  const ids = new Set(evs.map((e) => e.event_id));
  const perDay = groupBy(evs, (e) => localDayKey(e.ts, tz));
  let visitors = 0;
  for (const dayEvs of perDay.values()) visitors += new Set(dayEvs.map((e) => e.visitor_id)).size;
  return { pageviews: ids.size, visitors };
}
