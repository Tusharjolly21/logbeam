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

export interface OverviewReport {
  period: ResolvedPeriod;
  current: Totals;
  /** Same length of time just before, up to the same elapsed point. */
  previous: Totals;
  series: SeriesPoint[];
}

export interface BreakdownReport {
  period: ResolvedPeriod;
  rows: BreakdownRow[];
}

/** Read side of analytics, already scoped to one site by the caller. */
export interface AnalyticsReader {
  overview(siteId: string, period: Period): Promise<OverviewReport>;
  topPages(siteId: string, period: Period, limit: number): Promise<BreakdownReport>;
  /** Entry source per visitor-day; self-referrals count as direct (""). */
  topSources(siteId: string, period: Period, limit: number): Promise<BreakdownReport>;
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
