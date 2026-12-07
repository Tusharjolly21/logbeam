/**
 * What the MCP server needs from the rest of LogBeam. The app (apps/web) implements these on top of
 * its existing query layer and stores, so this package holds no SQL and no database clients.
 */

export type PeriodPreset = "today" | "yesterday" | "7d" | "30d" | "90d";
export const PERIOD_PRESETS: readonly PeriodPreset[] = ["today", "yesterday", "7d", "30d", "90d"];

/** A preset, or inclusive UTC days `YYYY-MM-DD`. */
export type Period = { preset: PeriodPreset } | { from: string; to: string };

/** The exact window a report covers, after clamping (ISO timestamps, end exclusive). */
export interface ResolvedPeriod {
  start: string;
  end: string;
  interval: "hour" | "day";
}

export interface Totals {
  /** Distinct pageview events. */
  pageviews: number;
  /** Unique visitors, counted per UTC day and summed. */
  visitors: number;
}

export interface SeriesPoint extends Totals {
  /** Bucket start, ISO. */
  t: string;
}

export interface BreakdownRow extends Totals {
  /** Page path, or referrer host ("" means direct / none). */
  key: string;
}

/** Visit-level numbers. Sessions are a visitor's events with no gap over 30 minutes, within one UTC day. */
export interface Engagement {
  sessions: number;
  /** Sessions with one pageview and no custom event. */
  bounces: number;
  /** Median seconds from first to last event, over sessions with 2+ events. Null when there are none. */
  medianDurationSeconds: number | null;
}

export interface OverviewReport {
  period: ResolvedPeriod;
  current: Totals;
  /** Same length of time just before, up to the same elapsed point. */
  previous: Totals;
  engagement: Engagement;
  previousEngagement: Engagement;
  series: SeriesPoint[];
}

export interface BreakdownReport {
  period: ResolvedPeriod;
  rows: BreakdownRow[];
}

/**
 * What traffic can be broken down by. Sources, UTM tags and entry pages come from each visitor-day's
 * first pageview, exit pages from its last; the rest count every pageview.
 */
export const DIMENSIONS = ["page", "entry_page", "exit_page", "source", "utm_source", "utm_medium", "utm_campaign", "country", "device", "browser", "os", "hostname"] as const;
export type BreakdownDimension = (typeof DIMENSIONS)[number];

/** Read side of traffic, already scoped to one site by the caller. */
export interface TrafficReader {
  overview(siteId: string, period: Period): Promise<OverviewReport>;
  topPages(siteId: string, period: Period, limit: number): Promise<BreakdownReport>;
  /** Entry source per visitor-day; self-referrals count as direct (""). */
  topSources(siteId: string, period: Period, limit: number): Promise<BreakdownReport>;
  breakdown(siteId: string, period: Period, dimension: BreakdownDimension, limit: number): Promise<BreakdownReport>;
}

export interface AiReferralReport {
  period: ResolvedPeriod;
  /** All unique visitors in the period, for shares. */
  totalVisitors: number;
  /** Referrer hosts of AI assistants (chatgpt.com, perplexity.ai...), by visitors. */
  rows: BreakdownRow[];
}

export interface CrawlerRow {
  provider: string;
  crawler: string;
  /** fetch (answering a user now), indexing, training or general. */
  purpose: string;
  path: string;
  requests: number;
  /** ISO timestamp. */
  lastSeen: string;
}

export interface AiCrawlerReport {
  period: ResolvedPeriod;
  requests: number;
  previousRequests: number;
  pages: number;
  providers: string[];
  rows: CrawlerRow[];
}

/** Visits that AI assistants sent, and AI bots that fetched the site. */
export interface AiTrafficReader {
  aiReferrals(siteId: string, period: Period, limit: number): Promise<AiReferralReport>;
  /** Null when this install does not track crawlers at all. */
  aiCrawlers(siteId: string, period: Period, limit: number): Promise<AiCrawlerReport | null>;
}

export interface GoalResultRow {
  id: string;
  name: string;
  /** "page" (path pattern) or "event" (custom event name). */
  kind: "page" | "event";
  match: string;
  /** Unique converting visitors, per day summed. */
  visitors: number;
  conversions: number;
}

export interface GoalsReport {
  period: ResolvedPeriod;
  totalVisitors: number;
  goals: GoalResultRow[];
}

export interface FunnelStepResult {
  name: string;
  kind: "page" | "event";
  match: string;
  /** Visitors who completed this step and every one before it, in order, on the same day. */
  visitors: number;
}

export interface FunnelResult {
  id: string;
  name: string;
  steps: FunnelStepResult[];
}

export interface FunnelsReport {
  period: ResolvedPeriod;
  funnels: FunnelResult[];
}

export interface ConversionReader {
  goals(siteId: string, period: Period): Promise<GoalsReport>;
  funnels(siteId: string, period: Period): Promise<FunnelsReport>;
}

export interface EventRow {
  /** Event name, or a property value ("" when the property is not set). */
  key: string;
  events: number;
  visitors: number;
}

export interface EventsReport {
  period: ResolvedPeriod;
  rows: EventRow[];
}

export interface EventReader {
  /** Custom event names, by visitors. */
  events(siteId: string, period: Period, limit: number): Promise<EventsReport>;
  /** Property keys seen on one event, most frequent first. */
  eventPropertyKeys(siteId: string, period: Period, event: string, limit: number): Promise<{ period: ResolvedPeriod; keys: string[] }>;
  /** Values of one property of one event. */
  eventPropertyValues(siteId: string, period: Period, event: string, property: string, limit: number): Promise<EventsReport>;
}

export const ATTRIBUTIONS = ["source", "landing", "campaign"] as const;
export type Attribution = (typeof ATTRIBUTIONS)[number];

export interface RevenueTotals {
  /** ISO 4217, the currency with the most revenue; "" when there were no sales. Amounts are in its minor unit (cents). */
  currency: string;
  netCents: number;
  grossCents: number;
  refundedCents: number;
  purchases: number;
  refunds: number;
  payingCustomers: number;
}

export interface RevenueReport {
  period: ResolvedPeriod;
  current: RevenueTotals;
  previous: RevenueTotals;
  visitors: number;
  /** Net revenue by the buyer's first touch, in the current period's currency. */
  attribution: { key: string; revenueCents: number; purchases: number; customers: number }[];
}

export interface RevenueReader {
  revenue(siteId: string, period: Period, by: Attribution, limit: number): Promise<RevenueReport>;
}

export interface VisitorSummary {
  /** Opaque id; rotates daily for sites in private mode. */
  visitorId: string;
  firstSeen: string;
  lastSeen: string;
  pageviews: number;
  events: number;
  entryPath: string;
  /** "" when direct. */
  entryReferrer: string;
  country: string;
  device: string;
  browser: string;
  os: string;
}

export interface VisitorReader {
  /** Most recently active first. */
  visitors(siteId: string, period: Period, limit: number): Promise<{ period: ResolvedPeriod; visitors: VisitorSummary[] }>;
}

/** Everything the tools read, already scoped to one site by the caller. The app implements it with the dashboard's own queries. */
export type AnalyticsReader = TrafficReader & AiTrafficReader & ConversionReader & EventReader & RevenueReader & VisitorReader;

export interface SiteSummary {
  id: string;
  name: string;
  domain: string;
}

export interface SiteCatalog {
  listForWorkspace(workspaceId: string): Promise<SiteSummary[]>;
}

/** Who a request acts for, after its bearer token was verified. */
export interface Principal {
  tokenId: string;
  workspaceId: string;
  /** Sites this token may read. Everything else is invisible. */
  siteIds: string[];
  scopes: string[];
}

export interface Authenticator {
  /** Returns null for a missing, malformed, unknown, expired or revoked token. */
  verify(token: string): Promise<Principal | null>;
}

export interface Logger {
  error(message: string, meta?: Record<string, unknown>): void;
}
