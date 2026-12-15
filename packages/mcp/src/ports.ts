/**
 * What the MCP server needs from the rest of LogBeam. The app (apps/web) implements these on top of
 * its existing query layer and stores, so this package holds no SQL and no database clients.
 */

export type PeriodPreset = "24h" | "today" | "yesterday" | "7d" | "30d" | "90d";
export const PERIOD_PRESETS: readonly PeriodPreset[] = ["24h", "today", "yesterday", "7d", "30d", "90d"];

/** A preset, or inclusive days `YYYY-MM-DD` in the site's time zone. */
export type Period = { preset: PeriodPreset } | { from: string; to: string };

/** The exact window a report covers, after clamping (ISO timestamps, end exclusive). */
export interface ResolvedPeriod {
  start: string;
  end: string;
  /** How the series is grouped: local hours, days, weeks (from Monday) or calendar months, by the length of the period. */
  interval: "hour" | "day" | "week" | "month";
  /** IANA zone the days and buckets follow: the site's own. */
  time_zone: string;
}

export interface Totals {
  /** Distinct pageview events. */
  pageviews: number;
  /** Unique visitors, counted per day (site time zone) and summed. */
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

/** Visit-level numbers. Sessions are a visitor's events with no gap over 30 minutes, within one day in the site's time zone. */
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
 * What traffic can be broken down by. Channels (organic_search, organic_social, email, paid_search, direct...) group
 * each visit's referrer and UTM tags. Regions and cities are keyed with their country: "IN|Maharashtra",
 * "IN|Maharashtra|Mumbai". Sources, channels, UTM tags and entry pages come from each visitor-day's
 * first pageview, exit pages from its last; the rest count every pageview.
 */
export const DIMENSIONS = ["page", "entry_page", "exit_page", "source", "channel", "utm_source", "utm_medium", "utm_campaign", "country", "region", "city", "device", "browser", "os", "hostname"] as const;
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
  /** Visitors who completed this step and every one before it, in order, within the funnel's window. */
  visitors: number;
}

export interface FunnelResult {
  id: string;
  name: string;
  /** Days a visitor has from the first step to each later one; 1 means the same day in the site's time zone. */
  windowDays: number;
  steps: FunnelStepResult[];
  /** Mean time from the first step to the last among visitors who finished, in ms; null when nobody did. */
  avgCompletionMs: number | null;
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

/** One page view or custom event in the live feed. Times are ISO strings in UTC. */
export interface LiveEvent {
  ts: string;
  type: "pageview" | "event";
  /** Custom event name; "" for page views. */
  name: string;
  path: string;
  /** Referrer host; "" for direct or internal navigation. */
  referrer: string;
  /** ISO 3166-1 alpha-2, upper case; "" when unknown. */
  country: string;
  device: string;
  browser: string;
  /** Friendly stable name for the visitor, like "Teal Fox". */
  visitor: string;
  /** Opaque; rotates daily for sites in private mode. */
  visitorId: string;
  /** Display name of the signed-in person behind the visitor, when the site identifies its users. */
  person?: string;
}

/** Who is on a site right now, as the dashboard's Realtime view shows it. */
export interface LiveSnapshot {
  /** Server time the snapshot was taken at, ISO. */
  now: string;
  /** Visitors with a page view or custom event in this many minutes count as on the site now. */
  windowMinutes: number;
  visitors: number;
  pageviews: number;
  /** Where active visitors are, by their latest page view. */
  pages: { path: string; visitors: number }[];
  countries: { country: string; visitors: number }[];
  /** Oldest first, one per minute, ending with the current minute. */
  minutes: { t: string; visitors: number; pageviews: number }[];
  /** Newest first, up to the last 30 minutes. */
  feed: LiveEvent[];
}

export interface LiveReader {
  /** Null when this install has no live view. */
  live(siteId: string, feedLimit: number): Promise<LiveSnapshot | null>;
}

/** A note pinned to one day of a site's charts, like "Launched on Product Hunt". */
export interface NoteSummary {
  id: string;
  /** YYYY-MM-DD in the site's time zone. */
  day: string;
  text: string;
}

export interface NoteReader {
  /** Notes on the days of the period, oldest first. */
  notes(siteId: string, period: Period): Promise<{ period: ResolvedPeriod; notes: NoteSummary[] }>;
}

/** Google Search Console figures: clicks, impressions, click rate (0..1) and average position (1 = top). */
export interface SearchFigures {
  clicks: number;
  impressions: number;
  /** Null without impressions. */
  ctr: number | null;
  /** Weighted by impressions. Null without impressions, and always for AI answers (Google gives none). */
  position: number | null;
}

export interface SearchFiguresRow extends SearchFigures {
  /** The search typed, the page address, the two-letter country code or the device (Desktop, Mobile, Tablet). */
  key: string;
}

/** Where a site's Google Search Console connection stands when it cannot be read. */
export const SEARCH_CONSOLE_GAPS = ["not_connected", "choose_property", "needs_reconnecting", "not_available"] as const;
export type SearchConsoleGap = (typeof SEARCH_CONSOLE_GAPS)[number];

export type GoogleSearchReport =
  | { status: SearchConsoleGap }
  | {
      status: "connected";
      /** The Search Console property, e.g. "sc-domain:example.com". */
      property: string;
      /** Google days (Pacific Time), inclusive. */
      days: { start: string; end: string };
      previousDays: { start: string; end: string };
      /** All of Google Search, AI answers included. */
      totals: SearchFigures;
      previous: SearchFigures;
      /** AI Overviews and AI Mode together. Null when the period is before Google had AI numbers (2026-05-18). */
      ai: { totals: SearchFigures; previous: SearchFigures; pages: SearchFiguresRow[]; partial: boolean } | null;
      queries: SearchFiguresRow[];
      pages: SearchFiguresRow[];
      countries: SearchFiguresRow[];
      devices: SearchFiguresRow[];
      /** First day Google is still filling in, when the period reaches it. */
      incompleteFrom: string | null;
    };

/** Google Search Console, read live from Google for sites that connected it. */
export interface SearchConsoleReader {
  googleSearch(siteId: string, period: Period, limit: number): Promise<GoogleSearchReport>;
}

/** Everything the tools read, already scoped to one site by the caller. The app implements it with the dashboard's own queries. */
export type AnalyticsReader = TrafficReader & AiTrafficReader & ConversionReader & EventReader & RevenueReader & VisitorReader & LiveReader & NoteReader & SearchConsoleReader;

/**
 * Write side. Only ever adds: nothing an access token does can delete or change what exists.
 * The app validates input with the same rules as the dashboard's forms and returns their messages.
 */
export type WriteResult<T> = { ok: true; value: T } | { ok: false; error: string };

export interface GoalInput {
  kind: "page" | "event";
  /** Page path pattern ("/pricing", "/blog/*") or custom event name. */
  match: string;
  /** Defaults to one made from the match. */
  name?: string;
}

export interface GoalSummary {
  id: string;
  name: string;
  kind: "page" | "event";
  match: string;
}

export interface FunnelInput {
  name: string;
  /** In order. Each step matches like a goal; it does not need to be a saved goal. */
  steps: GoalInput[];
  /** 1 to 30 days; default 1 (same day). */
  windowDays?: number;
}

export interface FunnelSummary {
  id: string;
  name: string;
  windowDays: number;
  steps: { name: string; kind: "page" | "event"; match: string }[];
}

export interface NoteInput {
  /** YYYY-MM-DD in the site's time zone. Defaults to today there. */
  day?: string;
  text: string;
}

export interface AnalyticsWriter {
  createGoal(siteId: string, input: GoalInput): Promise<WriteResult<GoalSummary>>;
  createFunnel(siteId: string, input: FunnelInput): Promise<WriteResult<FunnelSummary>>;
  /** Adding the same text to the same day again returns the existing note, so retries never make duplicates. */
  addNote(siteId: string, input: NoteInput): Promise<WriteResult<{ note: NoteSummary; existed: boolean }>>;
}

/** Scopes an access token can carry. analytics:write implies adding notes. */
export const SCOPE = { read: "analytics:read", write: "analytics:write", notes: "notes:write" } as const;

/** What a principal's scopes let it do through these tools. */
export function permissions(scopes: readonly string[]): { read: boolean; write: boolean; notes: boolean } {
  const has = (s: string) => scopes.includes(s);
  return { read: has(SCOPE.read), write: has(SCOPE.write), notes: has(SCOPE.write) || has(SCOPE.notes) };
}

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
  /** Sites this token may use. Everything else is invisible. */
  siteIds: string[];
  /** See SCOPE. */
  scopes: string[];
}

export interface Authenticator {
  /** Returns null for a missing, malformed, unknown, expired or revoked token. */
  verify(token: string): Promise<Principal | null>;
}

export interface Logger {
  error(message: string, meta?: Record<string, unknown>): void;
}
