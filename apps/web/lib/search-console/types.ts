/**
 * Google Search Console (lib/search-console): a site connects the Search Console property of its domain, and LogBeam
 * reads Google's numbers for it when a report is opened. Nothing is copied: Google keeps 16 months, LogBeam keeps
 * only the sealed refresh token (db/postgres/035_search_console.sql).
 */

/** One site's connection. */
export interface SearchConsoleConnection {
  siteId: string;
  /** The Google account that signed in ("" when Google did not say). */
  googleEmail: string;
  refreshSealed: string;
  /** "sc-domain:example.com" or "https://example.com/"; null until one is picked. */
  property: string | null;
  connectedBy: string | null;
  connectedAt: Date;
  /** When Google stopped accepting the token; null while it works. */
  brokenAt: Date | null;
  brokenReason: string | null;
}

export interface NewConnection {
  googleEmail: string;
  refreshSealed: string;
  property: string | null;
  connectedBy: string | null;
}

export interface SearchConsoleStore {
  get(siteId: string): Promise<SearchConsoleConnection | null>;
  /** Connects or reconnects a site: replaces its token and property and clears a broken mark. */
  save(siteId: string, connection: NewConnection): Promise<SearchConsoleConnection>;
  /** False when the site has no connection. */
  setProperty(siteId: string, property: string): Promise<boolean>;
  markBroken(siteId: string, reason: string, at: Date): Promise<void>;
  remove(siteId: string): Promise<boolean>;
}

/** A Search Console property the signed-in account can read. */
export interface SearchConsoleProperty {
  /** Google's siteUrl: "sc-domain:example.com" or "https://example.com/". */
  url: string;
  /** Google's permissionLevel: siteOwner, siteFullUser, siteRestrictedUser or siteUnverifiedUser. */
  permission: string;
}

/** What Search Console can group by (searchAnalytics.query `dimensions`). */
export type SearchDimension = "date" | "query" | "page" | "country" | "device";

/**
 * Which results Google counts: "overall" is every result on Google Search, AI features included; "generativeAi" is
 * only AI Overviews and AI Mode (counted together; Google does not split them). Google has AI numbers from
 * May 18, 2026; they come without keywords and without a position.
 */
export type SearchScope = "overall" | "generativeAi";

export interface SearchFilter {
  dimension: Exclude<SearchDimension, "date">;
  operator: "equals" | "contains" | "notContains";
  expression: string;
}

/** One searchAnalytics.query call. Dates are Google's own days, in Pacific Time. */
export interface SearchQuery {
  startDate: string;
  endDate: string;
  dimensions: SearchDimension[];
  scope: SearchScope;
  filters?: SearchFilter[];
  rowLimit?: number;
}

export interface SearchRow {
  keys: string[];
  clicks: number;
  impressions: number;
  /** Average position, 1 = top. Absent for the AI scope. */
  position?: number;
}

export interface SearchResult {
  rows: SearchRow[];
  /** First day whose numbers Google is still filling in (YYYY-MM-DD), when the range reaches it. */
  firstIncompleteDate: string | null;
}

/** Reads one connected property's numbers. The report code only knows this port: Google or sample data. */
export interface SearchAnalytics {
  query(q: SearchQuery): Promise<SearchResult>;
}

/** Google refused or failed a call. `revoked`: the token no longer works and the site must reconnect. */
export class GoogleApiError extends Error {
  constructor(
    message: string,
    readonly kind: "revoked" | "forbidden" | "failed",
    readonly status: number,
  ) {
    super(message);
    this.name = "GoogleApiError";
  }
}
