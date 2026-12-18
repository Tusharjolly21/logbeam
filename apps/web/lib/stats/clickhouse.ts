import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import type { DateRange } from "../range";
import { activeTimesWindow, toActiveTimes, type ActiveTimes } from "./active-times";
import type { JourneyEvent, VisitorRow } from "../journeys/types";
import { AI_HOSTS } from "./ai-sources";
import { channelSql } from "./channels";
import { SOURCE_SQL } from "./source";
import { CITY_SQL, REGION_SQL } from "./places";
import { ATTRIBUTION, type Dimension } from "./dimensions";
import { isDimensionFilter, isNegated, narrowsViews, PROP, VISITOR, type Filter } from "./filters";
import { buildCohorts, EMPTY_SPLIT, retentionWindow, type Cohort, type ReturningSplit, type ReturningStats, type VisitKind } from "./returning";
import { reachedPerStep } from "./funnel";
import { fillEventSeries, fillGoalSeries, fillSeries, fillVitalsSeries } from "./series";
import { bucketSql } from "./bucket-sql";
import { MAX_PROBLEM_GROUPS, type ProblemGroup, type ProblemStats } from "./problems";
import { FORM_ABANDON_EVENT, FORM_SUBMIT_EVENT, NOT_FOUND_EVENT, RAGE_CLICK_EVENT } from "@logbeam/shared";
import { DEEP_SCROLL, type ScrollReport, type ScrollRow, type ScrollStats } from "./scroll";
import { VITAL_METRICS, VITAL_THRESHOLDS, type VitalMetric, type VitalScore, type VitalsDimension, type VitalsPoint, type VitalsRow, type VitalsStats } from "./vitals";
import { PATH_EXIT, type NextSteps, type PathAnchor, type PathStats, type TopPath } from "./paths";
import type { FlowRow, PageFlow, PageGoals, PagePurchases, PageStats } from "./page-flow";
import type { GoalMatcher } from "../goals/types";
import { pathPatternToRegex } from "../goals/pattern";
import { paymentRows } from "../revenue/sql";
import { summarizeRevenue, type RevenueGroup } from "../revenue/summary";
import { latestRates, noRates, type RatesSource } from "../revenue/rates";
import { ATTRIBUTION_LOOKBACK_DAYS, BUYER_DIMENSIONS, type AttributionBy, type AttributionDetail, type AttributionRow, type BuyerDimension, type PurchaseRow, type RevenueStats, type RevenueSummary, type VisitorEvent } from "../revenue/types";
import { parseProps } from "./props";
import { sessionEventsSql, sessionsSql } from "./sessions-sql";
import type { Engagement } from "./sessions";
import type { AiReferralRow, AiReferralStats, ActivityStats, EngagementStats, EventDetail, EventRow, EventStats, FunnelCounts, FunnelStats, GoalDetail, GoalResult, GoalStats, Point, Row, SessionRow, SessionStats, StatsSource, Summary, VisitorListOptions, VisitorStats } from "./types";
import { DEFAULT_VISITOR_SORT, type VisitorSort } from "./visitor-sort";
import { payerOf } from "../revenue/props";

/**
 * Queries the `events` table written by the ingestion consumer:
 * ReplacingMergeTree, PARTITION BY toYYYYMM(ts), ORDER BY (site_id, ts, event_id).
 *
 * Rules that every query follows:
 * - Filter pageviews on type = 'pageview' (name is 'page_view' but type is the contract).
 * - Count pageviews with uniqExact(event_id): retried batches get a new ts, so rows with the
 *   same event_id can survive merges. We never use FINAL.
 * - Visitors are counted per day in the range's time zone ({tz:String}) and then summed, because private-mode visitor ids rotate daily.
 * - ts is DateTime64(3, 'UTC'); range bounds are passed as UTC strings.
 */

const ts = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");

/** Site and time range; uses the (site_id, ts) primary key. */
const IN_RANGE = `site_id = {site:String} AND ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')}`;
const WHERE = `${IN_RANGE} AND type = 'pageview'`;
/** One custom event name in range. */
const EVENT_WHERE = `${IN_RANGE} AND type = 'event' AND name = {name:String}`;

/**
 * A top-level property as text: strings unquoted, anything else as its JSON text
 * (42, true, {"a":1}). Missing properties are "".
 */
const PROP_VALUE = `if(JSONType(props, {prop:String}) = 'String', JSONExtractString(props, {prop:String}), JSONExtractRaw(props, {prop:String}))`;

/**
 * SQL expression for each dimension. These are constants, never user input: the dimension
 * name is validated by `isDimension` before it reaches the adapter.
 * Self-referrals and returns from a payment checkout count as direct (source.ts).
 */
const SOURCE = SOURCE_SQL;

/** What revenue is attributed to, read from the first touch. Mirrors TOUCH_READ in memory.ts. */
const TOUCH: Record<AttributionBy, string> = { source: SOURCE, landing: "path", campaign: "utm['utm_campaign']" };

/** Buyer dimensions, read from the first touch. Mirrors BUYER_READ in memory.ts. */
const BUYER_COLUMN: Record<BuyerDimension, string> = { source: SOURCE, landing: "path", country: "country", device: "device", browser: "browser", os: "os" };

/** The drill-down's name for its total row; not a buyer dimension. */
const TOTAL = "total";

/** Net revenue, purchases and paying customers of a group of touched payments. */
const REVENUE_COLUMNS = "sum(signed) AS revenue, countIf(type = 'purchase') AS purchases, uniqExactIf(customer, type = 'purchase' AND amount > 0) AS customers";

type PurchaseSqlRow = { event_id: string; visitor_id: string; customer: string; ts_ms: string; amount: string; currency: string; order_id: string; payer_name: string; payer_email: string; charged_amount: string; charged_currency: string };
const PURCHASE_COLUMNS = "event_id, visitor_id, customer, toUnixTimestamp64Milli(ts) AS ts_ms, amount, currency, order_id, payer_name, payer_email, charged_amount, charged_currency";
const purchaseRow = (r: PurchaseSqlRow): PurchaseRow => ({
  eventId: r.event_id,
  visitorId: r.visitor_id,
  customer: r.customer,
  ts: new Date(Number(r.ts_ms)).toISOString(),
  amountCents: Number(r.amount),
  currency: r.currency,
  orderId: r.order_id,
  payer: payerOf(r.payer_name, r.payer_email),
  charged: r.charged_currency ? { amountCents: Number(r.charged_amount), currency: r.charged_currency } : null,
});

const revenueRow = (key: string, r: { revenue: string; purchases: string; customers: string }): AttributionRow => ({
  key,
  revenueCents: Number(r.revenue),
  purchases: Number(r.purchases),
  customers: Number(r.customers),
});

const lookbackStart = (range: DateRange) => new Date(range.start.getTime() - ATTRIBUTION_LOOKBACK_DAYS * 86_400_000);

const COLUMN: Record<Dimension, string> = {
  page: "path",
  entry_page: "path",
  exit_page: "path",
  hostname: "host",
  source: SOURCE,
  channel: channelSql(SOURCE, "utm['utm_source']", "utm['utm_medium']"),
  ai_source: SOURCE,
  utm_source: "utm['utm_source']",
  utm_medium: "utm['utm_medium']",
  utm_campaign: "utm['utm_campaign']",
  device: "device",
  browser: "browser",
  os: "os",
  country: "country",
  region: REGION_SQL,
  city: CITY_SQL,
};

function params(siteId: string, range: DateRange, extra: Record<string, unknown> = {}) {
  return { site: siteId, start: ts(range.start), end: ts(range.end), tz: range.timeZone, ...extra };
}

/** A visitor's latest known country, device, browser and OS (where they are now, as the live feed shows). */
const LATEST_CLIENT = ["country", "device", "browser", "os"].map((c) => `argMaxIf(${c}, ts, ${c} != '') AS ${c}`).join(", ");

/** Leading ORDER BY keys per visitor sort; only these constants go into the SQL text. Ties fall to last activity, then id. */
const VISITOR_ORDER: Record<VisitorSort, string> = {
  recent: "",
  new: "min(ts) DESC, ",
  pageviews: "pageviews DESC, ",
  events: "events DESC, ",
};

/**
 * SQL condition for one goal. Only the parameter name is put into the SQL text; the pattern
 * or event name itself is bound as {gN:String}.
 */
function goalCondition(goal: GoalMatcher, param: string): string {
  return goal.kind === "page" ? `(type = 'pageview' AND match(path, {${param}:String}))` : `(type = 'event' AND name = {${param}:String})`;
}

/** Binds each matcher as {gN:String} and returns its SQL condition. */
function goalConditions(goals: readonly GoalMatcher[], values: Record<string, string>): string[] {
  return goals.map((g, i) => {
    values[`g${i}`] = g.kind === "page" ? pathPatternToRegex(g.match) : g.match;
    return goalCondition(g, `g${i}`);
  });
}

/**
 * Binds each filter's value as {fvN:String} (and a property name as {fpN:String}), N being its position in the
 * list, so values and property names never go into the SQL text.
 */
function filterValues(filters: readonly Filter[]): Record<string, string> {
  const out: Record<string, string> = {};
  filters.forEach((f, i) => {
    out[`fv${i}`] = f.value;
    if (f.dimension === PROP) out[`fp${i}`] = f.property ?? "";
  });
  return out;
}

/** SQL condition that `expr` meets filter number `i`. Mirrors `matchesFilter` in filters.ts. */
function filterPredicate(expr: string, f: Filter, i: number): string {
  const value = `{fv${i}:String}`;
  switch (f.op ?? "is") {
    case "is":
      return `${expr} = ${value}`;
    case "is_not":
      return `${expr} != ${value}`;
    case "contains":
      return `positionCaseInsensitiveUTF8(${expr}, ${value}) > 0`;
    case "not_contains":
      return `positionCaseInsensitiveUTF8(${expr}, ${value}) = 0`;
  }
}

/**
 * Whether an id is Private mode's daily one (32 lowercase hex characters, see returning.ts). Written without a `{32}`
 * so the query text never holds braces that look like a parameter.
 */
const dailyId = (col: string) => `(length(${col}) = 32 AND match(${col}, '^[0-9a-f]+$'))`;

/** Condition a visit (visitor-day) must meet for dimension filter number `i`, as a HAVING clause over its page views. */
function visitCondition(f: Filter, i: number): string {
  if (!isDimensionFilter(f)) throw new Error("property and visitor filters are checked over whole visits");
  const expr = COLUMN[f.dimension];
  switch (ATTRIBUTION[f.dimension]) {
    case "entry":
      return filterPredicate(`argMin(${expr}, ts)`, f, i);
    case "exit":
      return filterPredicate(`argMax(${expr}, ts)`, f, i);
    default:
      return `countIf(${filterPredicate(expr, f, i)}) > 0`;
  }
}

/**
 * Condition a visit must meet for property filter number `i`, over all its events. The negated operators keep
 * visits with no event that has the value (filters.ts), so they test the positive form's count for zero.
 */
function propVisitCondition(f: Filter, i: number): string {
  const name = `{fp${i}:String}`;
  const value = `if(JSONType(props, ${name}) = 'String', JSONExtractString(props, ${name}), JSONExtractRaw(props, ${name}))`;
  const positive: Filter = { ...f, op: f.op === "is_not" ? "is" : f.op === "not_contains" ? "contains" : (f.op ?? "is") };
  return `countIf(${filterPredicate(value, positive, i)}) ${isNegated(f.op) ? "= 0" : "> 0"}`;
}

export class ClickHouseStats implements StatsSource, AiReferralStats, EventStats, GoalStats, FunnelStats, EngagementStats, ActivityStats, VisitorStats, SessionStats, RevenueStats, PathStats, VitalsStats, ScrollStats, PageStats, ReturningStats, ProblemStats {
  constructor(
    private readonly client: ClickHouseClient,
    private readonly table = "events",
    /** Exchange rates for revenue totals across currencies; none by default, so other currencies are only counted. */
    private readonly rates: RatesSource = noRates,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env, rates: RatesSource = latestRates): ClickHouseStats {
    return new ClickHouseStats(clickHouseClient(env, { timeoutMs: 15_000, readonly: true }), "events", rates);
  }

  /** `AND ...` that keeps rows of the visits the filters pick (see filters.ts). Empty without filters. */
  private inVisits(filters: readonly Filter[]): string {
    const numbered = filters.map((f, i) => ({ f, i }));
    const dims = numbered.filter(({ f }) => isDimensionFilter(f));
    const props = numbered.filter(({ f }) => f.dimension === PROP);
    const kinds = numbered.filter(({ f }) => f.dimension === VISITOR);
    const visits = (where: string, having: string[]) => ` AND (toDate(ts, {tz:String}), visitor_id) IN (
         SELECT toDate(ts, {tz:String}) AS d, visitor_id FROM ${this.table} WHERE ${where}
         GROUP BY d, visitor_id HAVING ${having.join(" AND ")})`;
    return (
      (dims.length ? visits(WHERE, dims.map(({ f, i }) => visitCondition(f, i))) : "") +
      (props.length ? visits(`${IN_RANGE} AND type IN ('pageview', 'event')`, props.map(({ f, i }) => propVisitCondition(f, i))) : "") +
      (kinds.length
        ? ` AND (toDate(ts, {tz:String}), visitor_id) IN (
         SELECT d, visitor_id FROM (${this.visitKinds(WHERE)}) WHERE ${kinds.map(({ f, i }) => filterPredicate("kind", f, i)).join(" AND ")})`
        : "")
    );
  }

  /**
   * Every visit (visitor-day) of the page views `where` picks, with its kind (see returning.ts) and its page views.
   * A visitor's first day is their earliest page view before the range ends, at any time before it.
   * Mirrors visitKinds in memory.ts.
   */
  private visitKinds(where: string): string {
    return `SELECT v.d AS d, v.visitor_id AS visitor_id, v.pv AS pv,
              if(${dailyId("v.visitor_id")}, 'unknown', if(fs.first_day < v.d, 'returning', 'new')) AS kind
       FROM (
         SELECT toDate(ts, {tz:String}) AS d, visitor_id, uniqExact(event_id) AS pv
         FROM ${this.table} WHERE ${where} GROUP BY d, visitor_id
       ) AS v
       INNER JOIN (
         SELECT visitor_id, toDate(min(ts), {tz:String}) AS first_day FROM ${this.table}
         WHERE site_id = {site:String} AND type = 'pageview' AND ts < {end:DateTime64(3, 'UTC')}
           AND visitor_id IN (SELECT visitor_id FROM ${this.table} WHERE ${WHERE})
         GROUP BY visitor_id
       ) AS fs ON v.visitor_id = fs.visitor_id`;
  }

  async returningSplit(siteId: string, range: DateRange, filters: readonly Filter[] = []): Promise<ReturningSplit> {
    const rows = await this.rows<{ kind: VisitKind; visits: string }>(
      `SELECT kind, count() AS visits FROM (${this.visitKinds(`${WHERE}${this.inVisits(filters)}`)}) GROUP BY kind`,
      params(siteId, range, filterValues(filters)),
    );
    const out: ReturningSplit = { ...EMPTY_SPLIT };
    for (const r of rows) out[r.kind] = Number(r.visits);
    return out;
  }

  async weeklyRetention(siteId: string, weeks: number, now: Date, timeZone: string): Promise<Cohort[]> {
    const window = retentionWindow(now, timeZone, weeks);
    // Each remembered visitor active in the window, by week, joined with the week of their first page view ever.
    const rows = await this.rows<{ first_week: string; week: string; visitors: string }>(
      `SELECT toString(fs.first_week) AS first_week, toString(a.week) AS week, uniqExact(a.visitor_id) AS visitors
       FROM (
         SELECT DISTINCT visitor_id, toMonday(toDate(ts, {tz:String})) AS week FROM ${this.table}
         WHERE ${WHERE} AND NOT ${dailyId("visitor_id")}
       ) AS a
       INNER JOIN (
         SELECT visitor_id, toMonday(toDate(min(ts), {tz:String})) AS first_week FROM ${this.table}
         WHERE site_id = {site:String} AND type = 'pageview' AND ts < {end:DateTime64(3, 'UTC')}
           AND visitor_id IN (SELECT visitor_id FROM ${this.table} WHERE ${WHERE} AND NOT ${dailyId("visitor_id")})
         GROUP BY visitor_id
       ) AS fs ON a.visitor_id = fs.visitor_id
       WHERE fs.first_week >= toDate({first:String})
       GROUP BY first_week, week`,
      { site: siteId, start: ts(window.start), end: ts(now), tz: timeZone, first: window.weeks[0] },
    );
    return buildCohorts(
      window.weeks,
      rows.map((r) => ({ firstWeek: r.first_week, week: r.week, visitors: Number(r.visitors) })),
    );
  }

  /** `AND ...` for page views: the visits, narrowed by the event-dimension filters. */
  private inViews(filters: readonly Filter[]): string {
    return (
      this.inVisits(filters) +
      filters
        .map((f, i) => (isDimensionFilter(f) && narrowsViews(f) ? ` AND ${filterPredicate(COLUMN[f.dimension], f, i)}` : ""))
        .join("")
    );
  }

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }

  async summary(siteId: string, range: DateRange, filters: readonly Filter[] = []): Promise<Summary> {
    const where = `${WHERE}${this.inViews(filters)}`;
    const [r] = await this.rows<{ pageviews: string; visitors: string }>(
      `SELECT
         uniqExact(event_id) AS pageviews,
         (SELECT sum(v) FROM (
            SELECT uniqExact(visitor_id) AS v FROM ${this.table}
            WHERE ${where} GROUP BY toDate(ts, {tz:String})
         )) AS visitors
       FROM ${this.table} WHERE ${where}`,
      params(siteId, range, filterValues(filters)),
    );
    return { pageviews: Number(r?.pageviews ?? 0), visitors: Number(r?.visitors ?? 0) };
  }

  async series(siteId: string, range: DateRange, now: Date = new Date(), filters: readonly Filter[] = []): Promise<Point[]> {
    // Per bucket and local day, so a week or month counts visitors by the daily rule, like the summary.
    const rows = await this.rows<{ t: string; pageviews: string; visitors: string }>(
      `SELECT t, sum(pv) AS pageviews, sum(v) AS visitors FROM (
         SELECT ${bucketSql(range.interval)} AS t, toDate(ts, {tz:String}) AS d,
                uniqExact(event_id) AS pv, uniqExact(visitor_id) AS v
         FROM ${this.table} WHERE ${WHERE}${this.inViews(filters)}
         GROUP BY t, d
       )
       GROUP BY t ORDER BY t`,
      params(siteId, range, filterValues(filters)),
    );
    return fillSeries(range, rows.map((r) => ({ t: r.t, pageviews: Number(r.pageviews), visitors: Number(r.visitors) })), now);
  }

  async breakdown(siteId: string, range: DateRange, dimension: Dimension, limit: number, filters: readonly Filter[] = []): Promise<Row[]> {
    const attribution = ATTRIBUTION[dimension];
    const expr = COLUMN[dimension];
    // Page-view breakdowns count the narrowed page views; entry and exit breakdowns group whole visits.
    const query =
      attribution === "event"
        ? this.eventQuery(expr, `${WHERE}${this.inViews(filters)}`)
        : this.visitDayQuery(expr, attribution === "entry" ? "argMin" : "argMax", dimension === "ai_source", `${WHERE}${this.inVisits(filters)}`);
    const extra = { limit, ...filterValues(filters), ...(dimension === "ai_source" ? { ai: [...AI_HOSTS] } : {}) };
    const rows = await this.rows<{ key: string; pageviews: string; visitors: string }>(query, params(siteId, range, extra));
    return rows.map((r) => ({ key: r.key, pageviews: Number(r.pageviews), visitors: Number(r.visitors) }));
  }

  async aiReferrals(siteId: string, range: DateRange, limit: number): Promise<AiReferralRow[]> {
    // One argMin over the pair, so the host and the path come from the same first page view even on a tie.
    const rows = await this.rows<{ host: string; path: string; visitors: string; pageviews: string }>(
      `SELECT entry.1 AS host, entry.2 AS path, count() AS visitors, sum(pv) AS pageviews FROM (
         SELECT toDate(ts, {tz:String}) AS d, visitor_id,
                argMin((${SOURCE}, path), ts) AS entry,
                uniqExact(event_id) AS pv
         FROM ${this.table} WHERE ${WHERE}
         GROUP BY d, visitor_id
       )
       WHERE arrayExists(h -> entry.1 = h OR endsWith(entry.1, concat('.', h)), {ai:Array(String)})
       GROUP BY host, path ORDER BY visitors DESC, pageviews DESC, host ASC, path ASC
       LIMIT {limit:UInt32}`,
      params(siteId, range, { limit, ai: [...AI_HOSTS] }),
    );
    return rows.map((r) => ({ host: r.host, path: r.path, visitors: Number(r.visitors), pageviews: Number(r.pageviews) }));
  }

  /** Each page view grouped by its own value. Visitors summed per day like everywhere else. */
  private eventQuery(expr: string, where: string): string {
    return `SELECT key, sum(pv) AS pageviews, sum(v) AS visitors FROM (
         SELECT ${expr} AS key, toDate(ts, {tz:String}) AS d, uniqExact(event_id) AS pv, uniqExact(visitor_id) AS v
         FROM ${this.table} WHERE ${where}
         GROUP BY key, d
       )
       GROUP BY key ORDER BY visitors DESC, pageviews DESC, key ASC
       LIMIT {limit:UInt32}`;
  }

  /**
   * Each visitor-day grouped by the value on its first (argMin) or last (argMax) page view, so
   * later internal page views are not counted as "direct". With `aiOnly`, only referrers that
   * are an AI assistant host or one of its subdomains are kept.
   */
  private visitDayQuery(expr: string, pick: "argMin" | "argMax", aiOnly: boolean, where: string): string {
    const keep = aiOnly ? `WHERE arrayExists(h -> key = h OR endsWith(key, concat('.', h)), {ai:Array(String)})` : "";
    return `SELECT key, count() AS visitors, sum(pv) AS pageviews FROM (
         SELECT toDate(ts, {tz:String}) AS d, visitor_id,
                ${pick}(${expr}, ts) AS key,
                uniqExact(event_id) AS pv
         FROM ${this.table} WHERE ${where}
         GROUP BY d, visitor_id
       )
       ${keep}
       GROUP BY key ORDER BY visitors DESC, pageviews DESC, key ASC
       LIMIT {limit:UInt32}`;
  }

  async eventNames(siteId: string, range: DateRange, limit: number): Promise<EventRow[]> {
    return this.eventRows("name", `${IN_RANGE} AND type = 'event'`, params(siteId, range, { limit }));
  }

  async eventPropertyKeys(siteId: string, range: DateRange, name: string, limit: number): Promise<string[]> {
    const rows = await this.rows<{ key: string }>(
      `SELECT key FROM (
         SELECT arrayJoin(JSONExtractKeys(props)) AS key FROM ${this.table} WHERE ${EVENT_WHERE}
       )
       GROUP BY key ORDER BY count() DESC, key ASC
       LIMIT {limit:UInt32}`,
      params(siteId, range, { name, limit }),
    );
    return rows.map((r) => r.key);
  }

  async eventProperty(siteId: string, range: DateRange, name: string, prop: string, limit: number): Promise<EventRow[]> {
    return this.eventRows(PROP_VALUE, EVENT_WHERE, params(siteId, range, { name, prop, limit }));
  }

  async eventDetail(siteId: string, range: DateRange, name: string, limit: number, recentLimit: number, now: Date = new Date()): Promise<EventDetail> {
    const p = params(siteId, range, { name, limit, recent: recentLimit });
    const bucket = bucketSql(range.interval);
    const [totals, series, pages, sources, devices, countries, recent] = await Promise.all([
      this.eventRows("name", EVENT_WHERE, p),
      this.rows<{ t: string; events: string }>(
        `SELECT ${bucket} AS t, uniqExact(event_id) AS events
         FROM ${this.table} WHERE ${EVENT_WHERE} GROUP BY t`,
        p,
      ),
      this.eventRows("path", EVENT_WHERE, p),
      // Visits (visitor-days) with the event, grouped by the source of their first page view.
      this.rows<{ key: string; events: string; visitors: string }>(
        `SELECT src AS key, sum(c) AS events, count() AS visitors FROM (
           SELECT toDate(ts, {tz:String}) AS d, visitor_id,
                  uniqExactIf(event_id, type = 'event') AS c,
                  argMinIf(${SOURCE}, ts, type = 'pageview') AS src
           FROM ${this.table}
           WHERE ${IN_RANGE} AND (type = 'pageview' OR (type = 'event' AND name = {name:String}))
           GROUP BY d, visitor_id
           HAVING c > 0
         )
         GROUP BY key ORDER BY visitors DESC, events DESC, key ASC
         LIMIT {limit:UInt32}`,
        p,
      ),
      this.eventRows("device", EVENT_WHERE, p),
      this.eventRows("country", EVENT_WHERE, p),
      this.rows<{ event_id: string; t: string; visitor_id: string; path: string; props: string }>(
        `SELECT event_id, toUnixTimestamp64Milli(ts) AS t, visitor_id, path, props
         FROM ${this.table} WHERE ${EVENT_WHERE}
         ORDER BY ts DESC, event_id ASC
         LIMIT 1 BY event_id
         LIMIT {recent:UInt32}`,
        p,
      ),
    ]);
    return {
      events: totals[0]?.events ?? 0,
      visitors: totals[0]?.visitors ?? 0,
      series: fillEventSeries(range, series.map((r) => ({ t: r.t, events: Number(r.events) })), now),
      pages,
      sources: sources.map((r) => ({ key: r.key, events: Number(r.events), visitors: Number(r.visitors) })),
      devices,
      countries,
      recent: recent.map((r) => ({ id: r.event_id, ts: new Date(Number(r.t)).toISOString(), visitorId: r.visitor_id, path: r.path, props: parseProps(r.props) })),
    };
  }

  async engagement(siteId: string, range: DateRange, filters: readonly Filter[] = []): Promise<Engagement> {
    const [r] = await this.rows<{ sessions: string; bounces: string; timed: string; median: string }>(
      `SELECT count() AS sessions,
              countIf(views = 1 AND events = 0) AS bounces,
              countIf(views + events > 1) AS timed,
              quantileExactLowIf(0.5)(duration, views + events > 1) AS median
       FROM (${sessionsSql(this.table, `${IN_RANGE} AND type IN ('pageview', 'event')${this.inVisits(filters)}`)})`,
      params(siteId, range, filterValues(filters)),
    );
    return {
      sessions: Number(r?.sessions ?? 0),
      bounces: Number(r?.bounces ?? 0),
      medianDurationSeconds: Number(r?.timed ?? 0) > 0 ? Math.floor(Number(r?.median)) : null,
    };
  }

  async activeTimes(siteId: string, now: Date, timeZone: string): Promise<ActiveTimes> {
    const window = activeTimesWindow(now, timeZone);
    const local = "toTimeZone(ts, {tz:String})";
    // Per weekday, hour and local date first, so a visitor counts once per hour of each day.
    const rows = await this.rows<{ weekday: string; hour: string; visitors: string }>(
      `SELECT weekday, hour, sum(v) AS visitors FROM (
         SELECT toDayOfWeek(${local}) - 1 AS weekday, toHour(${local}) AS hour, toDate(${local}) AS d, uniqExact(visitor_id) AS v
         FROM ${this.table} WHERE ${IN_RANGE} AND type IN ('pageview', 'event')
         GROUP BY weekday, hour, d
       )
       GROUP BY weekday, hour`,
      { site: siteId, start: ts(window.start), end: ts(window.end), tz: timeZone },
    );
    return toActiveTimes(window, rows.map((r) => ({ weekday: Number(r.weekday), hour: Number(r.hour), visitors: Number(r.visitors) })));
  }

  async visitors(siteId: string, range: DateRange, limit: number, offset: number, { goal, sort = DEFAULT_VISITOR_SORT }: VisitorListOptions = {}): Promise<VisitorRow[]> {
    const values: Record<string, string> = {};
    const converted = goal ? `HAVING countIf(${goalConditions([goal], values)[0]}) > 0` : "";
    const rows = await this.rows<Record<string, string>>(
      `SELECT visitor_id,
              toUnixTimestamp64Milli(min(ts)) AS first_seen,
              toUnixTimestamp64Milli(max(ts)) AS last_seen,
              uniqExactIf(event_id, type = 'pageview') AS pageviews,
              uniqExactIf(event_id, type = 'event') AS events,
              argMinIf(path, ts, type = 'pageview') AS entry_path,
              argMinIf(${SOURCE}, ts, type = 'pageview') AS entry_referrer,
              ${LATEST_CLIENT}
       FROM ${this.table} WHERE ${IN_RANGE} AND type IN ('pageview', 'event')
       GROUP BY visitor_id
       ${converted}
       ORDER BY ${VISITOR_ORDER[sort]}max(ts) DESC, visitor_id ASC
       LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
      params(siteId, range, { limit, offset, ...values }),
    );
    return rows.map((r) => ({
      visitorId: r.visitor_id!,
      firstSeen: new Date(Number(r.first_seen)).toISOString(),
      lastSeen: new Date(Number(r.last_seen)).toISOString(),
      pageviews: Number(r.pageviews),
      events: Number(r.events),
      entryPath: r.entry_path!,
      entryReferrer: r.entry_referrer!,
      country: r.country!,
      device: r.device!,
      browser: r.browser!,
      os: r.os!,
    }));
  }

  async sessions(siteId: string, range: DateRange, limit: number, offset: number, visitorId?: string): Promise<SessionRow[]> {
    const where = `${IN_RANGE} AND type IN ('pageview', 'event')${visitorId === undefined ? "" : " AND visitor_id = {visitor:String}"}`;
    const firstView = (expr: string) => `argMinIf(${expr}, ts, type = 'pageview')`;
    const rows = await this.rows<Record<string, string>>(
      `SELECT visitor_id,
              toUnixTimestamp64Milli(min(ts)) AS start_ms,
              toUnixTimestamp64Milli(max(ts)) AS end_ms,
              uniqExactIf(event_id, type = 'pageview') AS views,
              uniqExactIf(event_id, type = 'event') AS custom_events,
              ${firstView("path")} AS entry_path,
              argMaxIf(path, ts, type = 'pageview') AS exit_path,
              ${firstView(SOURCE)} AS entry_source,
              ${firstView("utm['utm_source']")} AS utm_s,
              ${firstView("utm['utm_medium']")} AS utm_m,
              ${firstView("utm['utm_campaign']")} AS utm_c,
              argMin(country, ts) AS first_country, argMin(device, ts) AS first_device,
              argMin(browser, ts) AS first_browser, argMin(os, ts) AS first_os
       FROM (${sessionEventsSql(this.table, where, ["path", "host", "referrer", "utm", "country", "device", "browser", "os"])})
       GROUP BY visitor_id, d, session_no
       ORDER BY start_ms DESC, visitor_id ASC
       LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
      params(siteId, range, { limit, offset, ...(visitorId === undefined ? {} : { visitor: visitorId }) }),
    );
    return rows.map((r) => {
      const start = Number(r.start_ms);
      const end = Number(r.end_ms);
      return {
        visitorId: r.visitor_id!,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        durationSeconds: Math.floor((end - start) / 1000),
        pageviews: Number(r.views),
        events: Number(r.custom_events),
        entryPath: r.entry_path!,
        exitPath: r.exit_path!,
        source: r.entry_source!,
        utmSource: r.utm_s!,
        utmMedium: r.utm_m!,
        utmCampaign: r.utm_c!,
        country: r.first_country!,
        device: r.first_device!,
        browser: r.first_browser!,
        os: r.first_os!,
      };
    });
  }

  async visitorEvents(siteId: string, visitorId: string, from: Date, to: Date, limit: number): Promise<JourneyEvent[]> {
    const rows = await this.rows<Record<string, string>>(
      `SELECT event_id, toUnixTimestamp64Milli(ts) AS ts_ms, type, name, host, path, referrer, country, device, browser, os, props
       FROM ${this.table}
       WHERE site_id = {site:String} AND visitor_id = {visitor:String} AND type IN ('pageview', 'event')
         AND ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')}
       ORDER BY ts ASC, event_id ASC
       LIMIT {limit:UInt32}`,
      { site: siteId, visitor: visitorId, start: ts(from), end: ts(to), limit },
    );
    return rows.map((r) => ({
      id: r.event_id!,
      ts: new Date(Number(r.ts_ms)).toISOString(),
      type: r.type === "event" ? "event" : "pageview",
      name: r.name!,
      host: r.host!,
      path: r.path!,
      referrer: r.referrer!,
      country: r.country!,
      device: r.device!,
      browser: r.browser!,
      os: r.os!,
      props: parseProps(r.props!),
    }));
  }

  async revenueSummary(siteId: string, range: DateRange): Promise<RevenueSummary> {
    const [rows, rates] = await Promise.all([this.rows<{ currency: string; type: string; events: string; cents: string; customers: string }>(
      `SELECT currency, type, count() AS events, sum(amount) AS cents, uniqExactIf(customer, type = 'purchase' AND amount > 0) AS customers
       FROM (${paymentRows(this.table, `${IN_RANGE} AND type IN ('purchase', 'refund')`)})
       GROUP BY currency, type`,
      params(siteId, range),
    ), this.rates()]);
    const groups: RevenueGroup[] = rows.map((r) => ({
      currency: r.currency,
      type: r.type === "refund" ? "refund" : "purchase",
      events: Number(r.events),
      cents: Number(r.cents),
      payingCustomers: Number(r.customers),
    }));
    return summarizeRevenue(groups, rates);
  }

  async purchases(siteId: string, range: DateRange, limit: number, offset: number): Promise<PurchaseRow[]> {
    const rows = await this.rows<PurchaseSqlRow>(
      `SELECT ${PURCHASE_COLUMNS}
       FROM (${paymentRows(this.table, `${IN_RANGE} AND type = 'purchase'`)})
       ORDER BY ts DESC, event_id DESC
       LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
      params(siteId, range, { limit, offset }),
    );
    return rows.map(purchaseRow);
  }

  async visitorPurchases(siteId: string, visitorId: string, from: Date, to: Date, limit: number): Promise<PurchaseRow[]> {
    const rows = await this.rows<PurchaseSqlRow>(
      `SELECT ${PURCHASE_COLUMNS}
       FROM (${paymentRows(this.table, `${IN_RANGE} AND visitor_id = {visitor:String} AND type = 'purchase'`)})
       ORDER BY ts ASC, event_id ASC
       LIMIT {limit:UInt32}`,
      { site: siteId, visitor: visitorId, start: ts(from), end: ts(to), limit },
    );
    return rows.map(purchaseRow);
  }

  /**
   * The range's payments in {currency:String}: type, amount, customer, signed (refunds negative),
   * key (the value of the first touch for `by`) and b0, b1... (`columns` read from that same page view).
   * The touch is the visitor's first page view in the look-back window up to the range's end. One
   * that comes after the payment does not count, so then key and every column are ''.
   */
  private touchedPayments(by: AttributionBy, columns: readonly string[] = []): string {
    const values = [TOUCH[by], ...columns];
    const picked = values.map((_, i) => `if(touched, tupleElement(touch_row, ${i + 1}), '') AS ${i === 0 ? "key" : `b${i - 1}`}`);
    return `SELECT type, amount, customer, if(type = 'refund', -amount, amount) AS signed,
              (first_ts != toDateTime64(0, 3, 'UTC') AND first_ts <= ts) AS touched,
              ${picked.join(", ")}
       FROM (${paymentRows(this.table, `${IN_RANGE} AND type IN ('purchase', 'refund')`, "AND currency = {currency:String}")}) AS pay
       LEFT JOIN (
         SELECT visitor_id, min(ts) AS first_ts, argMin(tuple(${values.join(", ")}), ts) AS touch_row
         FROM ${this.table}
         WHERE site_id = {site:String} AND type = 'pageview' AND ts >= {lookback:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')}
         GROUP BY visitor_id
       ) AS first USING (visitor_id)`;
  }

  async attribution(siteId: string, range: DateRange, by: AttributionBy, currency: string, limit: number): Promise<AttributionRow[]> {
    const rows = await this.rows<{ key: string; revenue: string; purchases: string; customers: string }>(
      `SELECT key, ${REVENUE_COLUMNS} FROM (${this.touchedPayments(by)})
       GROUP BY key ORDER BY revenue DESC, purchases DESC, key ASC
       LIMIT {limit:UInt32}`,
      params(siteId, range, { currency, limit, lookback: ts(lookbackStart(range)) }),
    );
    return rows.map((r) => revenueRow(r.key, r));
  }

  async attributionDetail(siteId: string, range: DateRange, by: AttributionBy, key: string, currency: string, limit: number): Promise<AttributionDetail> {
    // One row per payment and dimension (plus one for the total), so one scan answers every breakdown.
    // Only the constant dimension names go into the SQL text.
    const pairs = [`('${TOTAL}', key)`, ...BUYER_DIMENSIONS.map((d, i) => `('${d}', b${i})`)];
    const rows = await this.rows<{ dim: string; value: string; revenue: string; purchases: string; customers: string }>(
      `SELECT dim, value, ${REVENUE_COLUMNS} FROM (
         SELECT type, amount, customer, signed, arrayJoin([${pairs.join(", ")}]) AS pair
         FROM (${this.touchedPayments(by, BUYER_DIMENSIONS.map((d) => BUYER_COLUMN[d]))})
         WHERE key = {touch:String}
       )
       GROUP BY tupleElement(pair, 1) AS dim, tupleElement(pair, 2) AS value
       ORDER BY dim ASC, revenue DESC, purchases DESC, value ASC
       LIMIT {limit:UInt32} BY dim`,
      params(siteId, range, { currency, limit, touch: key, lookback: ts(lookbackStart(range)) }),
    );
    const breakdowns = Object.fromEntries(BUYER_DIMENSIONS.map((d) => [d, [] as AttributionRow[]])) as Record<BuyerDimension, AttributionRow[]>;
    let total: AttributionRow = { key, revenueCents: 0, purchases: 0, customers: 0 };
    for (const r of rows) {
      if (r.dim === TOTAL) total = revenueRow(key, r);
      else if ((BUYER_DIMENSIONS as readonly string[]).includes(r.dim)) breakdowns[r.dim as BuyerDimension].push(revenueRow(r.value, r));
    }
    return { total, breakdowns };
  }

  async eventsOfVisitors(siteId: string, visitorIds: readonly string[], from: Date, to: Date, limit: number): Promise<VisitorEvent[]> {
    if (visitorIds.length === 0) return [];
    const rows = await this.rows<Record<string, string>>(
      `SELECT visitor_id, event_id, toUnixTimestamp64Milli(ts) AS ts_ms, type, name, host, path, referrer, country, device, browser, os, props
       FROM ${this.table}
       WHERE site_id = {site:String} AND visitor_id IN {ids:Array(String)} AND type IN ('pageview', 'event')
         AND ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')}
       ORDER BY visitor_id ASC, ts ASC, event_id ASC
       LIMIT {limit:UInt32}`,
      { site: siteId, ids: [...visitorIds], start: ts(from), end: ts(to), limit },
    );
    return rows.map((r) => ({
      visitorId: r.visitor_id!,
      id: r.event_id!,
      ts: new Date(Number(r.ts_ms)).toISOString(),
      type: r.type === "event" ? "event" : "pageview",
      name: r.name!,
      host: r.host!,
      path: r.path!,
      referrer: r.referrer!,
      country: r.country!,
      device: r.device!,
      browser: r.browser!,
      os: r.os!,
      props: parseProps(r.props!),
    }));
  }

  async goalConversions(siteId: string, range: DateRange, goals: readonly GoalMatcher[]): Promise<GoalResult[]> {
    if (goals.length === 0) return [];
    const values: Record<string, string> = {};
    const columns = goalConditions(goals, values).map((cond, i) => `uniqExactIf(visitor_id, ${cond}) AS v${i}, uniqExactIf(event_id, ${cond}) AS c${i}`);
    const sums = goals.map((_, i) => `sum(v${i}) AS v${i}, sum(c${i}) AS c${i}`);
    // Inner query: per-day uniques, so visitors follow the same daily rule as everywhere else.
    const [r] = await this.rows<Record<string, string>>(
      `SELECT ${sums.join(", ")} FROM (
         SELECT toDate(ts, {tz:String}) AS d, ${columns.join(", ")}
         FROM ${this.table} WHERE ${IN_RANGE} AND type IN ('pageview', 'event')
         GROUP BY d
       )`,
      params(siteId, range, values),
    );
    return goals.map((_, i) => ({ visitors: Number(r?.[`v${i}`] ?? 0), conversions: Number(r?.[`c${i}`] ?? 0) }));
  }

  async scrollDepth(siteId: string, range: DateRange, limit: number): Promise<ScrollReport> {
    const views = this.scrollViewsSql();
    const p = params(siteId, range, { limit });
    const [rows, [all]] = await Promise.all([
      this.rows<Record<string, string>>(`SELECT path AS key, ${SCROLL_COLUMNS} FROM (${views}) GROUP BY key ORDER BY views DESC, key ASC LIMIT {limit:UInt32}`, p),
      this.rows<Record<string, string>>(`SELECT ${SCROLL_COLUMNS} FROM (${views})`, p),
    ]);
    return { all: scrollTotals(all), rows: rows.map((r) => ({ key: r.key!, ...scrollTotals(r) })) };
  }

  /** Scroll events in range, each once (retries share an event id), with their page and depth. */
  private scrollViewsSql(): string {
    return `SELECT event_id, any(path) AS path, JSONExtractUInt(any(props), 'depth') AS depth
      FROM ${this.table} WHERE ${IN_RANGE} AND type = 'scroll' GROUP BY event_id`;
  }

  async pageScroll(siteId: string, range: DateRange, path: string): Promise<Omit<ScrollRow, "key">> {
    const [r] = await this.rows<Record<string, string>>(`SELECT ${SCROLL_COLUMNS} FROM (${this.scrollViewsSql()}) WHERE path = {path:String}`, params(siteId, range, { path }));
    return scrollTotals(r);
  }

  /**
   * One row per session with a page view: `views`, its page views as (epoch ms, path) in time order (then event
   * id), and `seq`, their paths with repeats in a row collapsed. Mirrors MemoryStats.pageFlow.
   */
  private sessionViewsSql(): string {
    return `SELECT arrayMap(x -> (x.1, x.2), arraySort(x -> (x.1, x.3), groupUniqArrayIf((toUnixTimestamp64Milli(ts), path, event_id), type = 'pageview'))) AS views,
             arrayMap(x -> x.2, views) AS raw,
             arrayFilter((p, i) -> i = 1 OR p != raw[i - 1], raw, arrayEnumerate(raw)) AS seq
      FROM (${sessionEventsSql(this.table, `${IN_RANGE} AND type IN ('pageview', 'event')`, ["path"])})
      GROUP BY visitor_id, d, session_no
      HAVING length(seq) > 0`;
  }

  async pageFlow(siteId: string, range: DateRange, path: string, limit: number): Promise<PageFlow> {
    // Per session: where the page sits in the collapsed path (`at`), and the seconds from each of its views to the next page view (`gaps`).
    const sessions = `SELECT seq, arrayFilter(i -> seq[i] = {path:String}, arrayEnumerate(seq)) AS at,
             arrayMap(j -> intDiv(views[j + 1].1 - views[j].1, 1000), arrayFilter(j -> views[j].2 = {path:String} AND j < length(views), arrayEnumerate(views))) AS gaps
      FROM (${this.sessionViewsSql()})`;
    const p = params(siteId, range, { path, limit });
    const [[totals], rows] = await Promise.all([
      this.rows<{ total: string; entries: string; exits: string; timed: string; median: string }>(
        `SELECT sum(length(at)) AS total,
                countIf(has(at, 1)) AS entries,
                countIf(has(at, length(seq))) AS exits,
                sum(length(gaps)) AS timed,
                quantileExactLowArray(0.5)(gaps) AS median
         FROM (${sessions}) WHERE length(at) > 0`,
        p,
      ),
      // Both lists from one pass: one row per appearance and side. Only the constant side names go into the SQL text.
      this.rows<{ side: string; key: string; n: string }>(
        `SELECT side, key, count() AS n FROM (
           SELECT arrayJoin([('previous', if(i = 1, '', seq[i - 1])), ('next', if(i = length(seq), '', seq[i + 1]))]) AS pair, pair.1 AS side, pair.2 AS key
           FROM (SELECT seq, arrayJoin(at) AS i FROM (${sessions}))
         )
         GROUP BY side, key ORDER BY side ASC, n DESC, key ASC
         LIMIT {limit:UInt32} BY side`,
        p,
      ),
    ]);
    const list = (side: string): FlowRow[] => rows.filter((r) => r.side === side).map((r) => ({ key: r.key, count: Number(r.n) }));
    const timed = Number(totals?.timed ?? 0);
    return {
      total: Number(totals?.total ?? 0),
      entries: Number(totals?.entries ?? 0),
      exits: Number(totals?.exits ?? 0),
      previous: list("previous"),
      next: list("next"),
      timeOnPage: { timed, medianSeconds: timed > 0 ? Number(totals!.median) : null },
    };
  }

  async pageGoals(siteId: string, range: DateRange, path: string, goals: readonly GoalMatcher[]): Promise<PageGoals> {
    const values: Record<string, string> = {};
    // A goal hit at or after the visit's first view of the page: its latest hit is no earlier than that view.
    // With no hit, maxIf gives the zero time, which is never.
    const conds = goalConditions(goals, values);
    const latest = conds.map((c, i) => `, maxIf(ts, ${c}) AS h${i}`).join("");
    const reached = conds.map((_, i) => `, countIf(h${i} >= seen) AS r${i}`).join("");
    const [r] = await this.rows<Record<string, string>>(
      `SELECT count() AS visits${reached} FROM (
         SELECT minIf(ts, type = 'pageview' AND path = {path:String}) AS seen${latest}
         FROM ${this.table} WHERE ${IN_RANGE} AND type IN ('pageview', 'event')
         GROUP BY toDate(ts, {tz:String}), visitor_id
         HAVING countIf(type = 'pageview' AND path = {path:String}) > 0
       )`,
      params(siteId, range, { ...values, path }),
    );
    return { visits: Number(r?.visits ?? 0), reached: goals.map((_, i) => Number(r?.[`r${i}`] ?? 0)) };
  }

  async pagePurchases(siteId: string, range: DateRange, path: string, currency: string): Promise<PagePurchases> {
    const [r] = await this.rows<{ purchases: string; buyers: string; revenue: string }>(
      `SELECT count() AS purchases, uniqExactIf(customer, amount > 0) AS buyers, sum(amount) AS revenue
       FROM (${paymentRows(this.table, `${IN_RANGE} AND type = 'purchase'`, "AND currency = {currency:String}")}) AS pay
       INNER JOIN (
         SELECT visitor_id, min(ts) AS first_ts FROM ${this.table}
         WHERE site_id = {site:String} AND type = 'pageview' AND path = {path:String}
           AND ts >= {lookback:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')}
         GROUP BY visitor_id
       ) AS seen USING (visitor_id)
       WHERE seen.first_ts <= pay.ts`,
      params(siteId, range, { path, currency, lookback: ts(lookbackStart(range)) }),
    );
    return { purchases: Number(r?.purchases ?? 0), buyers: Number(r?.buyers ?? 0), revenueCents: Number(r?.revenue ?? 0) };
  }

  async problemGroups(siteId: string, range: DateRange): Promise<ProblemGroup[]> {
    // The event names are constants; nothing from a request goes into the SQL text. Mirrors problemKey in problems.ts.
    const rows = await this.rows<Record<string, string | number>>(
      `SELECT name, path, key, detail, count() AS count, uniqExact(visitor_id) AS visitors, sum(clicks) AS clicks,
              formatDateTime(max(ts), '%Y-%m-%dT%H:%i:%SZ', 'UTC') AS last
       FROM (
         SELECT name, path, visitor_id, ts,
                multiIf(name = '${NOT_FOUND_EVENT}', JSONExtractString(props, 'from'), name = '${RAGE_CLICK_EVENT}', JSONExtractString(props, 'target'), JSONExtractString(props, 'form')) AS key,
                multiIf(name = '${FORM_ABANDON_EVENT}', JSONExtractString(props, 'field'), name = '${FORM_SUBMIT_EVENT}' AND JSONExtractBool(props, 'returned'), '1', '') AS detail,
                if(name = '${RAGE_CLICK_EVENT}', JSONExtractUInt(props, 'clicks'), 0) AS clicks
         FROM ${this.table} WHERE ${IN_RANGE} AND type = 'problem' LIMIT 1 BY event_id
       )
       GROUP BY name, path, key, detail
       ORDER BY count DESC LIMIT {limit:UInt32}`,
      params(siteId, range, { limit: MAX_PROBLEM_GROUPS }),
    );
    return rows.map((r) => ({
      name: String(r.name),
      path: String(r.path),
      key: String(r.key),
      detail: String(r.detail),
      count: Number(r.count),
      visitors: Number(r.visitors),
      clicks: Number(r.clicks),
      last: String(r.last),
    }));
  }

  /** Vitals events in range, each once (retries share an event id). */
  private vitalsRowsSql(): string {
    return `SELECT event_id, ts, path, device, browser, country, props
      FROM ${this.table} WHERE ${IN_RANGE} AND type = 'vitals' LIMIT 1 BY event_id`;
  }

  async vitalsSummary(siteId: string, range: DateRange): Promise<Record<VitalMetric, VitalScore>> {
    const [r] = await this.rows<Record<string, number | string | null>>(
      `SELECT ${VITAL_METRICS.map((m) => vitalScoreSql(m, `a_${m}`, `${m}_`)).join(",\n       ")}
       FROM (SELECT ${VITAL_METRICS.map((m) => `${vitalValuesSql(m)} AS a_${m}`).join(", ")} FROM (${this.vitalsRowsSql()}))`,
      params(siteId, range),
    );
    return Object.fromEntries(VITAL_METRICS.map((m) => [m, readScore(r ?? {}, `${m}_`)])) as Record<VitalMetric, VitalScore>;
  }

  async vitalsSeries(siteId: string, range: DateRange, metric: VitalMetric, now: Date = new Date()): Promise<VitalsPoint[]> {
    const bucket = bucketSql(range.interval);
    const rows = await this.rows<Record<string, number | string | null>>(
      `SELECT t, ${vitalScoreSql(metric, "a", "")} FROM (
         SELECT ${bucket} AS t, ${vitalValuesSql(metric)} AS a
         FROM (${this.vitalsRowsSql()}) GROUP BY t
       ) WHERE length(a) > 0`,
      params(siteId, range),
    );
    return fillVitalsSeries(range, rows.map((r) => ({ t: String(r.t), p75: readScore(r, "").p75, samples: Number(r.samples) })), now);
  }

  async vitalsBreakdown(siteId: string, range: DateRange, dimension: VitalsDimension, metric: VitalMetric, limit: number): Promise<VitalsRow[]> {
    const column = VITALS_COLUMNS[dimension];
    const rows = await this.rows<Record<string, number | string | null>>(
      `SELECT key, ${vitalScoreSql(metric, "a", "")} FROM (
         SELECT ${column} AS key, ${vitalValuesSql(metric)} AS a FROM (${this.vitalsRowsSql()}) GROUP BY key
       ) WHERE length(a) > 0
       ORDER BY samples DESC, key ASC LIMIT {limit:UInt32}`,
      params(siteId, range, { limit }),
    );
    return rows.map((r) => ({ key: String(r.key), ...readScore(r, "") }));
  }

  /**
   * One row per session with a page view: `seq`, its page paths by time (then event id) with repeats in
   * a row collapsed, and `at`, where {first:String} first appears (0 when it doesn't). Mirrors paths.ts.
   */
  private sessionPathsSql(): string {
    return `SELECT seq, indexOf(seq, {first:String}) AS at FROM (
      SELECT arrayMap(x -> x.2, arraySort(x -> (x.1, x.3), groupUniqArrayIf((ts, path, event_id), type = 'pageview'))) AS raw,
             arrayFilter((p, i) -> i = 1 OR p != raw[i - 1], raw, arrayEnumerate(raw)) AS seq
      FROM (${sessionEventsSql(this.table, `${IN_RANGE} AND type IN ('pageview', 'event')`, ["path"])})
      GROUP BY visitor_id, d, session_no
      HAVING length(seq) > 0
    )`;
  }

  async nextSteps(siteId: string, range: DateRange, prefix: readonly string[], anchor: PathAnchor, limit: number): Promise<NextSteps> {
    const n = prefix.length;
    // Only constant SQL is chosen here; the prefix travels as parameters.
    const [key, cond] =
      n === 0
        ? [anchor === "entry" ? "seq[1]" : "arrayJoin(arrayDistinct(seq))", "1"]
        : anchor === "entry"
          ? ["seq[{n:UInt32} + 1]", "arraySlice(seq, 1, {n:UInt32}) = {prefix:Array(String)}"]
          : ["seq[at + {n:UInt32}]", "at > 0 AND arraySlice(seq, at, {n:UInt32}) = {prefix:Array(String)}"];
    const p = params(siteId, range, { first: prefix[0] ?? "", n, prefix: [...prefix], limit });
    const [rows, [count]] = await Promise.all([
      this.rows<{ key: string; sessions: string }>(
        `SELECT key, count() AS sessions FROM (SELECT ${key} AS key FROM (${this.sessionPathsSql()}) WHERE ${cond})
         GROUP BY key ORDER BY sessions DESC, key ASC LIMIT {limit:UInt32}`,
        p,
      ),
      this.rows<{ total: string }>(`SELECT count() AS total FROM (${this.sessionPathsSql()}) WHERE ${cond}`, p),
    ]);
    return { total: Number(count?.total ?? 0), rows: rows.map((r) => ({ key: r.key ?? PATH_EXIT, sessions: Number(r.sessions) })) };
  }

  async topPaths(siteId: string, range: DateRange, steps: number, limit: number): Promise<{ total: number; rows: TopPath[] }> {
    const p = params(siteId, range, { first: "", steps, limit });
    const [rows, [count]] = await Promise.all([
      this.rows<{ path: string[]; sessions: string }>(
        `SELECT arraySlice(seq, 1, {steps:UInt32}) AS path, count() AS sessions FROM (${this.sessionPathsSql()}) WHERE length(seq) >= 2
         GROUP BY path ORDER BY sessions DESC, path ASC LIMIT {limit:UInt32}`,
        p,
      ),
      this.rows<{ total: string }>(`SELECT count() AS total FROM (${this.sessionPathsSql()}) WHERE length(seq) >= 2`, p),
    ]);
    return { total: Number(count?.total ?? 0), rows: rows.map((r) => ({ path: r.path, sessions: Number(r.sessions) })) };
  }

  async goalDetail(siteId: string, range: DateRange, goal: GoalMatcher, limit: number, now: Date = new Date()): Promise<GoalDetail> {
    const values: Record<string, string> = {};
    const [cond] = goalConditions([goal], values);
    const p = params(siteId, range, { ...values, limit });
    const where = `${IN_RANGE} AND type IN ('pageview', 'event') AND ${cond}`;
    const bucket = bucketSql(range.interval);
    const [[totals], series, pages, sources, devices, countries] = await Promise.all([
      this.goalConversions(siteId, range, [goal]),
      // Per bucket and local day, so visitors follow the daily rule inside a bucket too.
      this.rows<{ t: string; visitors: string; conversions: string }>(
        `SELECT t, sum(v) AS visitors, sum(c) AS conversions FROM (
           SELECT ${bucket} AS t, toDate(ts, {tz:String}) AS d,
                  uniqExact(visitor_id) AS v, uniqExact(event_id) AS c
           FROM ${this.table} WHERE ${where}
           GROUP BY t, d
         )
         GROUP BY t`,
        p,
      ),
      this.eventRows("path", where, p),
      // Visits (visitor-days) that converted, grouped by the source of their first page view.
      this.rows<{ key: string; events: string; visitors: string }>(
        `SELECT src AS key, sum(c) AS events, count() AS visitors FROM (
           SELECT toDate(ts, {tz:String}) AS d, visitor_id,
                  uniqExactIf(event_id, ${cond}) AS c,
                  argMinIf(${SOURCE}, ts, type = 'pageview') AS src
           FROM ${this.table}
           WHERE ${IN_RANGE} AND (type = 'pageview' OR ${cond})
           GROUP BY d, visitor_id
           HAVING c > 0
         )
         GROUP BY key ORDER BY visitors DESC, events DESC, key ASC
         LIMIT {limit:UInt32}`,
        p,
      ),
      this.eventRows("device", where, p),
      this.eventRows("country", where, p),
    ]);
    return {
      ...totals!,
      series: fillGoalSeries(range, series.map((r) => ({ t: r.t, visitors: Number(r.visitors), conversions: Number(r.conversions) })), now),
      pages,
      sources: sources.map((r) => ({ key: r.key, events: Number(r.events), visitors: Number(r.visitors) })),
      devices,
      countries,
    };
  }

  /**
   * Runs the funnelProgress automaton (funnel.ts) per visitor, or per visitor-day for a 1 day
   * window, with arrayFold over that visitor's step events sorted by time then event id. The
   * accumulator is (start of the latest chain at each step, first completion time), -1 for none;
   * the arrayMap reads the previous event's starts, which is what walking steps backwards does in
   * TypeScript. Retried duplicates cannot advance a chain twice either way.
   */
  async funnel(siteId: string, range: DateRange, steps: readonly GoalMatcher[], windowDays = 1): Promise<FunnelCounts> {
    if (steps.length === 0) return { reached: [], avgCompletionMs: null };
    const values: Record<string, string> = {};
    const conds = goalConditions(steps, values);
    const n = steps.length;
    const starts = `arrayMap(i -> if(e.3[i] = 1, if(i = 1, e.1, if(acc.1[i - 1] != -1 AND e.1 - acc.1[i - 1] <= {window_ms:Int64}, acc.1[i - 1], acc.1[i])), acc.1[i]), range(1, ${n + 1}))`;
    const group = windowDays <= 1 ? "visitor_id, toDate(ts, {tz:String})" : "visitor_id";
    const rows = await this.rows<{ level: string; visitors: string; done_ms: string; done_n: string }>(
      `SELECT level, count() AS visitors, sumIf(done, done >= 0) AS done_ms, countIf(done >= 0) AS done_n FROM (
         SELECT r.2 AS done, arrayMax(arrayMap(i -> if(r.1[i] != -1, i, 0), range(1, ${n + 1}))) AS level
         FROM (
           SELECT arrayFold(
                    (acc, e) -> (${starts}, if(acc.2 = -1 AND ${starts}[${n}] != -1, e.1 - ${starts}[${n}], acc.2)),
                    arraySort(x -> (x.1, x.2), groupArrayIf((toUnixTimestamp64Milli(ts), event_id, [${conds.map((c) => `toUInt8(${c})`).join(", ")}]), ${conds.join(" OR ")})),
                    (arrayWithConstant(${n}, toInt64(-1)), toInt64(-1))
                  ) AS r
           FROM ${this.table} WHERE ${IN_RANGE} AND type IN ('pageview', 'event')
           GROUP BY ${group}
         )
       )
       WHERE level > 0
       GROUP BY level`,
      { ...params(siteId, range, values), window_ms: Math.max(1, Math.round(windowDays)) * 86_400_000 },
    );
    const reached = reachedPerStep(n, rows.map((r) => [Number(r.level), Number(r.visitors)]));
    const doneMs = rows.reduce((sum, r) => sum + Number(r.done_ms), 0);
    const doneN = rows.reduce((sum, r) => sum + Number(r.done_n), 0);
    return { reached, avgCompletionMs: doneN === 0 ? null : Math.round(doneMs / doneN) };
  }

  /** Events and daily-unique visitors per value of `expr`. */
  private async eventRows(expr: string, where: string, query_params: Record<string, unknown>): Promise<EventRow[]> {
    const rows = await this.rows<{ key: string; events: string; visitors: string }>(
      `SELECT key, sum(c) AS events, sum(v) AS visitors FROM (
         SELECT ${expr} AS key, toDate(ts, {tz:String}) AS d, uniqExact(event_id) AS c, uniqExact(visitor_id) AS v
         FROM ${this.table} WHERE ${where}
         GROUP BY key, d
       )
       GROUP BY key ORDER BY visitors DESC, events DESC, key ASC
       LIMIT {limit:UInt32}`,
      query_params,
    );
    return rows.map((r) => ({ key: r.key, events: Number(r.events), visitors: Number(r.visitors) }));
  }
}

/** Page views measured, their depths added up, and how many reached DEEP_SCROLL. Mirrors scrollReport. */
const SCROLL_COLUMNS = `count() AS views, sum(depth) AS total, countIf(depth >= ${DEEP_SCROLL}) AS deep`;
const scrollTotals = (r: Record<string, string> | undefined) => ({ views: Number(r?.views ?? 0), total: Number(r?.total ?? 0), deep: Number(r?.deep ?? 0) });

/** Columns a vitals breakdown groups by; only these constants reach the SQL text. */
const VITALS_COLUMNS: Record<VitalsDimension, string> = { page: "path", device: "device", browser: "browser", country: "country" };

/** One metric's values over the rows that measured it. `m` is one of VITAL_METRICS, a constant. */
function vitalValuesSql(m: VitalMetric): string {
  return `groupArrayIf(JSONExtractFloat(props, '${m}'), JSONHas(props, '${m}'))`;
}

/**
 * samples, p75 (nearest rank below, as vitals.ts), good and poor counts over the values array `a`,
 * as columns with the prefix. Thresholds are constants.
 */
function vitalScoreSql(m: VitalMetric, a: string, prefix: string): string {
  const [good, poor] = VITAL_THRESHOLDS[m];
  return `length(${a}) AS ${prefix}samples,
       if(length(${a}) = 0, NULL, arraySort(${a})[toUInt32(floor(0.75 * (greatest(length(${a}), 1) - 1))) + 1]) AS ${prefix}p75,
       arrayCount(x -> x <= ${good}, ${a}) AS ${prefix}good,
       arrayCount(x -> x > ${poor}, ${a}) AS ${prefix}poor`;
}

function readScore(r: Record<string, number | string | null>, prefix: string): VitalScore {
  const samples = Number(r[`${prefix}samples`] ?? 0);
  const good = Number(r[`${prefix}good`] ?? 0);
  const poor = Number(r[`${prefix}poor`] ?? 0);
  const p = r[`${prefix}p75`];
  return { samples, p75: p === null || p === undefined ? null : Number(p), good, needs: samples - good - poor, poor };
}
