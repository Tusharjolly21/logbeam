export type CollectionMode = "private" | "product";

export interface Site {
  id: string;
  workspaceId: string;
  /** Bare hostname, e.g. "example.com". */
  domain: string;
  name: string;
  /** Public project key sent by the tracking script, e.g. "lb_live_…". Not a secret. */
  publicKey: string;
  mode: CollectionMode;
  /** Exact origins allowed to send events, e.g. "https://example.com". */
  allowedOrigins: string[];
  /** IANA time zone the site's days and times follow: "Today", chart buckets, times in lists, reports. */
  timezone: string;
  createdAt: Date;
}

export interface NewSite {
  id: string;
  workspaceId: string;
  domain: string;
  name: string;
  publicKey: string;
  mode: CollectionMode;
  allowedOrigins: string[];
  /** IANA zone, already validated. */
  timezone: string;
}

export type InsertResult = "created" | "domain_taken" | "site_limit";

/** Persistence port; Postgres in production, memory in tests and demo mode. */
export interface SiteStore {
  /** Inserts unless the workspace already has `maxSites` sites or the same domain. Atomic per workspace. */
  insert(site: NewSite, maxSites: number): Promise<InsertResult>;
  listForWorkspace(workspaceId: string): Promise<Site[]>;
  /** Only returns the site if it belongs to the workspace. */
  get(workspaceId: string, siteId: string): Promise<Site | null>;
  getByPublicKey(publicKey: string): Promise<Site | null>;
  /** Any site by id, whatever its workspace. For public pages that already proved access another way (a share link). */
  getById(siteId: string): Promise<Site | null>;
  /** For billing: which workspace a site belongs to (event quotas). */
  getWorkspaceIdForSite(siteId: string): Promise<string | null>;
  /** For billing: every site id in a workspace (usage counting). */
  listSiteIds(workspaceId: string): Promise<string[]>;
  updateSettings(workspaceId: string, siteId: string, patch: { name: string; mode: CollectionMode; allowedOrigins: string[]; timezone?: string }): Promise<boolean>;
  /** Changes only the time zone (the one-click "use my time zone"). Zone already validated. */
  setTimeZone(workspaceId: string, siteId: string, timezone: string): Promise<boolean>;
  delete(workspaceId: string, siteId: string): Promise<boolean>;
}

/** A site's id and the workspace it belongs to. */
export interface SiteRef {
  id: string;
  workspaceId: string;
}

/** Every site across all workspaces. For maintenance jobs (data retention), never for request handling. */
export interface SiteDirectory {
  listAllSites(): Promise<SiteRef[]>;
}
