import {
  createAccessTokenService,
  createMemoryTokenStore,
  createPostgresTokenStore,
  type AccessTokenService,
  type CreateError,
  type WorkspaceDirectory,
} from "@logbeam/access-tokens";
import type { AuthStore } from "@logbeam/auth";
import type { AnalyticsReader, Authenticator, Period, ResolvedPeriod, RevenueTotals, SiteCatalog } from "@logbeam/mcp";
import type { SiteStore } from "@logbeam/sites";
import { poolFor } from "./db";
import { previousRange, resolveRange, type DateRange } from "./range";
import type { CrawlerStats } from "./crawlers/types";
import type { FunnelStore } from "./funnels/types";
import type { GoalStore } from "./goals/types";
import type { RevenueSummary } from "./revenue/types";
import type { AnalyticsStore, Row } from "./stats/types";

type Env = Record<string, string | undefined>;

/** Turns an MCP period into the dashboard's DateRange, with the same clamping the dashboard applies. */
export function toDateRange(period: Period, now: Date): DateRange {
  return "preset" in period ? resolveRange({ range: period.preset }, now) : resolveRange({ range: "custom", from: period.from, to: period.to }, now);
}

const resolved = (r: DateRange): ResolvedPeriod => ({ start: r.start.toISOString(), end: r.end.toISOString(), interval: r.interval });
const rows = (r: Row[]) => r.map(({ key, visitors, pageviews }) => ({ key, visitors, pageviews }));

const money = (r: RevenueSummary): RevenueTotals => ({
  currency: r.currency,
  netCents: r.netCents,
  grossCents: r.grossCents,
  refundedCents: r.refundedCents,
  purchases: r.purchases,
  refunds: r.refunds,
  payingCustomers: r.payingCustomers,
});

export interface ReaderDeps {
  stats: AnalyticsStore;
  goals: Pick<GoalStore, "list">;
  funnels: Pick<FunnelStore, "list">;
  /** Left out where AI crawlers are not tracked. */
  crawlers?: CrawlerStats;
  now?: () => Date;
}

/** The MCP server's read port, implemented with the dashboard's own queries so both always agree. */
export function createAnalyticsReader({ stats, goals, funnels, crawlers, now = () => new Date() }: ReaderDeps): AnalyticsReader {
  const breakdown = async (siteId: string, period: Period, dimension: Parameters<AnalyticsStore["breakdown"]>[2], limit: number) => {
    const range = toDateRange(period, now());
    return { period: resolved(range), rows: rows(await stats.breakdown(siteId, range, dimension, limit)) };
  };
  return {
    async overview(siteId, period) {
      const at = now();
      const range = toDateRange(period, at);
      const before = previousRange(range, at);
      const [current, previous, engagement, previousEngagement, series] = await Promise.all([
        stats.summary(siteId, range),
        stats.summary(siteId, before),
        stats.engagement(siteId, range),
        stats.engagement(siteId, before),
        stats.series(siteId, range, at),
      ]);
      return { period: resolved(range), current, previous, engagement, previousEngagement, series };
    },
    topPages: (siteId, period, limit) => breakdown(siteId, period, "page", limit),
    topSources: (siteId, period, limit) => breakdown(siteId, period, "source", limit),
    breakdown,
    async aiReferrals(siteId, period, limit) {
      const range = toDateRange(period, now());
      const [summary, ai] = await Promise.all([stats.summary(siteId, range), stats.breakdown(siteId, range, "ai_source", limit)]);
      return { period: resolved(range), totalVisitors: summary.visitors, rows: rows(ai) };
    },
    async aiCrawlers(siteId, period, limit) {
      if (!crawlers) return null;
      const at = now();
      const range = toDateRange(period, at);
      const r = await crawlers.report(siteId, range, previousRange(range, at), {}, at);
      return {
        period: resolved(range),
        requests: r.requests,
        previousRequests: r.previousRequests,
        pages: r.pages,
        providers: r.providerNames,
        rows: r.rows.slice(0, limit).map(({ provider, crawler, purpose, path, requests, lastSeen }) => ({ provider, crawler, purpose, path, requests, lastSeen })),
      };
    },
    async goals(siteId, period) {
      const range = toDateRange(period, now());
      const list = await goals.list(siteId);
      const [summary, results] = await Promise.all([stats.summary(siteId, range), list.length ? stats.goalConversions(siteId, range, list) : Promise.resolve([])]);
      return {
        period: resolved(range),
        totalVisitors: summary.visitors,
        goals: list.map((g, i) => ({ id: g.id, name: g.name, kind: g.kind, match: g.match, ...(results[i] ?? { visitors: 0, conversions: 0 }) })),
      };
    },
    async funnels(siteId, period) {
      const range = toDateRange(period, now());
      const list = await funnels.list(siteId);
      const reached = await Promise.all(list.map((f) => stats.funnel(siteId, range, f.steps)));
      return {
        period: resolved(range),
        funnels: list.map((f, i) => ({ id: f.id, name: f.name, steps: f.steps.map((s, j) => ({ name: s.name, kind: s.kind, match: s.match, visitors: reached[i]![j] ?? 0 })) })),
      };
    },
    async events(siteId, period, limit) {
      const range = toDateRange(period, now());
      return { period: resolved(range), rows: await stats.eventNames(siteId, range, limit) };
    },
    async eventPropertyKeys(siteId, period, event, limit) {
      const range = toDateRange(period, now());
      return { period: resolved(range), keys: await stats.eventPropertyKeys(siteId, range, event, limit) };
    },
    async eventPropertyValues(siteId, period, event, property, limit) {
      const range = toDateRange(period, now());
      return { period: resolved(range), rows: await stats.eventProperty(siteId, range, event, property, limit) };
    },
    async revenue(siteId, period, by, limit) {
      const at = now();
      const range = toDateRange(period, at);
      const [current, previous, summary] = await Promise.all([stats.revenueSummary(siteId, range), stats.revenueSummary(siteId, previousRange(range, at)), stats.summary(siteId, range)]);
      const attribution = current.currency ? await stats.attribution(siteId, range, by, current.currency, limit) : [];
      return { period: resolved(range), current: money(current), previous: money(previous), visitors: summary.visitors, attribution };
    },
    async visitors(siteId, period, limit) {
      const range = toDateRange(period, now());
      return { period: resolved(range), visitors: await stats.visitors(siteId, range, limit, 0) };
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
