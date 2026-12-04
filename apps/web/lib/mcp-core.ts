import {
  createAccessTokenService,
  createMemoryTokenStore,
  createPostgresTokenStore,
  type AccessTokenService,
  type CreateError,
  type WorkspaceDirectory,
} from "@logbeam/access-tokens";
import type { AuthStore } from "@logbeam/auth";
import type { AnalyticsReader, Authenticator, Period, ResolvedPeriod, SiteCatalog } from "@logbeam/mcp";
import type { SiteStore } from "@logbeam/sites";
import { poolFor } from "./db";
import { previousRange, resolveRange, type DateRange } from "./range";
import type { Row, StatsSource } from "./stats/types";

type Env = Record<string, string | undefined>;

/** Turns an MCP period into the dashboard's DateRange, with the same clamping the dashboard applies. */
export function toDateRange(period: Period, now: Date): DateRange {
  return "preset" in period ? resolveRange({ range: period.preset }, now) : resolveRange({ range: "custom", from: period.from, to: period.to }, now);
}

const resolved = (r: DateRange): ResolvedPeriod => ({ start: r.start.toISOString(), end: r.end.toISOString(), interval: r.interval });
const rows = (r: Row[]) => r.map(({ key, visitors, pageviews }) => ({ key, visitors, pageviews }));

/** The MCP server's read port, implemented with the dashboard's own queries so both always agree. */
export function createAnalyticsReader(stats: StatsSource, now: () => Date = () => new Date()): AnalyticsReader {
  return {
    async overview(siteId, period) {
      const at = now();
      const range = toDateRange(period, at);
      const [current, previous, series] = await Promise.all([
        stats.summary(siteId, range),
        stats.summary(siteId, previousRange(range, at)),
        stats.series(siteId, range, at),
      ]);
      return { period: resolved(range), current, previous, series };
    },
    async topPages(siteId, period, limit) {
      const range = toDateRange(period, now());
      return { period: resolved(range), rows: rows(await stats.breakdown(siteId, range, "page", limit)) };
    },
    async topSources(siteId, period, limit) {
      const range = toDateRange(period, now());
      return { period: resolved(range), rows: rows(await stats.breakdown(siteId, range, "source", limit)) };
    },
  };
}

export function createSiteCatalog(store: Pick<SiteStore, "listForWorkspace">): SiteCatalog {
  return {
    async listForWorkspace(workspaceId) {
      return (await store.listForWorkspace(workspaceId)).map(({ id, name, domain }) => ({ id, name, domain }));
    },
  };
}

export function createWorkspaceDirectory(sites: Pick<SiteStore, "listSiteIds">, auth: Pick<AuthStore, "findWorkspace">): WorkspaceDirectory {
  return {
    siteIds: (workspaceId) => sites.listSiteIds(workspaceId),
    isMember: async (workspaceId, userId) => (await auth.findWorkspace(workspaceId, userId)) !== null,
  };
}

export function createAuthenticator(tokens: Pick<AccessTokenService, "verify">): Authenticator {
  return {
    async verify(secret) {
      const p = await tokens.verify(secret);
      return p && { tokenId: p.tokenId, workspaceId: p.workspaceId, siteIds: p.siteIds, scopes: p.scopes };
    },
  };
}

/** Postgres when DATABASE_URL is set (apply db/postgres/005_access_tokens.sql), memory in demo mode. */
export function createAccessTokensFromEnv(directory: WorkspaceDirectory, env: Env = process.env): AccessTokenService {
  if (env.DATABASE_URL) return createAccessTokenService({ store: createPostgresTokenStore(poolFor(env.DATABASE_URL)), directory });
  if (env.LOGBEAM_DEMO_DATA === "1") return createAccessTokenService({ store: createMemoryTokenStore(), directory });
  throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
}

const MESSAGES: Record<CreateError, string> = {
  invalid_name: "Give the token a name of 1 to 80 characters.",
  no_sites: "Pick at least one site.",
  unknown_site: "One of the sites no longer exists. Reload and try again.",
  invalid_expiry: "Pick an expiry.",
  invalid_scope: "Unknown permission.",
  too_many_tokens: "This workspace has 50 active tokens. Revoke one first.",
};
export const tokenErrorMessage = (e: CreateError) => MESSAGES[e];

/** Public URL of the MCP endpoint, shown in setup instructions. */
export function mcpUrl(env: Env = process.env): string {
  return `${(env.LOGBEAM_APP_URL || "https://app.logbeam.io").replace(/\/+$/, "")}/api/mcp`;
}

/** Expiry choices offered in the form. null = never. */
export const EXPIRY_CHOICES: { value: string; days: number | null; label: string }[] = [
  { value: "30", days: 30, label: "30 days" },
  { value: "90", days: 90, label: "90 days" },
  { value: "365", days: 365, label: "1 year" },
  { value: "never", days: null, label: "Never" },
];
export function parseExpiry(value: string): number | null | undefined {
  const c = EXPIRY_CHOICES.find((x) => x.value === value);
  return c ? c.days : undefined;
}
