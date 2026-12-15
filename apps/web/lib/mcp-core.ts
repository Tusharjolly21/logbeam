import {
  ACCESS_LEVELS,
  accessLevelOf,
  createAccessTokenService,
  isAccessLevel,
  type AccessLevel,
  type Scope,
  createMemoryTokenStore,
  createPostgresTokenStore,
  type AccessTokenService,
  type CreateError,
  type TokenPrincipal,
  type WorkspaceDirectory,
} from "@logbeam/access-tokens";
import type { AuthStore } from "@logbeam/auth";
import type { AnalyticsReader, AnalyticsWriter, Authenticator, BreakdownDimension, BreakdownReport, OverviewReport, Period, ResolvedPeriod, RevenueTotals, SiteCatalog } from "@logbeam/mcp";
import type { SiteStore } from "@logbeam/sites";
import { poolFor } from "./db";
import { previousRange, resolveRange, type DateRange } from "./range";
import { localDayKey } from "./timezone";
import type { CrawlerStats } from "./crawlers/types";
import { googleSearchReport } from "./search-console/assistant";
import type { SearchSource } from "./search-console/read";
import type { FunnelStore } from "./funnels/types";
import { FUNNEL_CREATE_ERRORS, parseFunnelSteps } from "./funnels/validate";
import type { GoalStore } from "./goals/types";
import { GOAL_CREATE_ERRORS, parseGoalInput } from "./goals/validate";
import type { NoteStore } from "./notes/types";
import { NOTE_LIMIT_ERROR, parseNoteInput } from "./notes/validate";
import type { RevenueSummary } from "./revenue/types";
import { MAX_FEED_LIMIT, type RealtimeSource } from "./realtime/types";
import type { Filter } from "./stats/filters";
import type { AnalyticsStore, Row } from "./stats/types";

type Env = Record<string, string | undefined>;

/** Turns an MCP period into the dashboard's DateRange, with the same clamping the dashboard applies. */
export function toDateRange(period: Period, now: Date, timeZone = "UTC"): DateRange {
  return "preset" in period ? resolveRange({ range: period.preset }, now, timeZone) : resolveRange({ range: "custom", from: period.from, to: period.to }, now, timeZone);
}

/** The site's time zone, or UTC when the site cannot be found (it is then refused elsewhere anyway). */
export type TimeZoneOf = (siteId: string) => Promise<string>;
const utc: TimeZoneOf = async () => "UTC";
const dayIn = (ms: number, timeZone: string) => localDayKey(new Date(ms).toISOString(), timeZone);
const resolved = (r: DateRange): ResolvedPeriod => ({ start: r.start.toISOString(), end: r.end.toISOString(), interval: r.interval, time_zone: r.timeZone });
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

/** Pages listed in a live answer: enough for a wide live view, well under the source's cap. */
export const LIVE_PAGE_LIMIT = 20;

export interface ReaderDeps {
  stats: AnalyticsStore;
  goals: Pick<GoalStore, "list">;
  funnels: Pick<FunnelStore, "list">;
  notes: Pick<NoteStore, "list">;
  /** Left out where AI crawlers are not tracked. */
  crawlers?: CrawlerStats;
  /** Where each site's Google Search Console stands. Left out: Google is not set up on this install. */
  searchConsole?: (siteId: string) => Promise<SearchSource>;
  /** The Realtime view's source. Left out: no live view on this install. */
  live?: () => RealtimeSource;
  /** Days are counted in each site's own time zone, like on the dashboard. */
  timeZoneOf?: TimeZoneOf;
  now?: () => Date;
}

/**
 * The read port with the dashboard's report filters on traffic reports (the Stats API passes them; MCP tools
 * do not, yet). Filters follow the dashboard: page-level ones narrow page views, visit-level ones narrow visits.
 */
export interface FilteredAnalyticsReader extends AnalyticsReader {
  overview(siteId: string, period: Period, filters?: readonly Filter[]): Promise<OverviewReport>;
  breakdown(siteId: string, period: Period, dimension: BreakdownDimension, limit: number, filters?: readonly Filter[]): Promise<BreakdownReport>;
}

/** The MCP server's and the Stats API's read port, implemented with the dashboard's own queries so all three always agree. */
export function createAnalyticsReader({ stats, goals, funnels, notes, crawlers, searchConsole, live, timeZoneOf = utc, now = () => new Date() }: ReaderDeps): FilteredAnalyticsReader {
  const rangeOf = async (siteId: string, period: Period, at: Date = now()) => toDateRange(period, at, await timeZoneOf(siteId));
  const breakdown = async (siteId: string, period: Period, dimension: Parameters<AnalyticsStore["breakdown"]>[2], limit: number, filters: readonly Filter[] = []) => {
    const range = await rangeOf(siteId, period);
    return { period: resolved(range), rows: rows(await stats.breakdown(siteId, range, dimension, limit, filters)) };
  };
  return {
    async overview(siteId, period, filters: readonly Filter[] = []) {
      const at = now();
      const range = await rangeOf(siteId, period, at);
      const before = previousRange(range, at);
      const [current, previous, engagement, previousEngagement, series] = await Promise.all([
        stats.summary(siteId, range, filters),
        stats.summary(siteId, before, filters),
        stats.engagement(siteId, range, filters),
        stats.engagement(siteId, before, filters),
        stats.series(siteId, range, at, filters),
      ]);
      return { period: resolved(range), current, previous, engagement, previousEngagement, series };
    },
    topPages: (siteId, period, limit) => breakdown(siteId, period, "page", limit),
    topSources: (siteId, period, limit) => breakdown(siteId, period, "source", limit),
    breakdown,
    async aiReferrals(siteId, period, limit) {
      const range = await rangeOf(siteId, period);
      const [summary, ai] = await Promise.all([stats.summary(siteId, range), stats.breakdown(siteId, range, "ai_source", limit)]);
      return { period: resolved(range), totalVisitors: summary.visitors, rows: rows(ai) };
    },
    async aiCrawlers(siteId, period, limit) {
      if (!crawlers) return null;
      const at = now();
      const range = await rangeOf(siteId, period, at);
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
      const range = await rangeOf(siteId, period);
      const list = await goals.list(siteId);
      const [summary, results] = await Promise.all([stats.summary(siteId, range), list.length ? stats.goalConversions(siteId, range, list) : Promise.resolve([])]);
      return {
        period: resolved(range),
        totalVisitors: summary.visitors,
        goals: list.map((g, i) => ({ id: g.id, name: g.name, kind: g.kind, match: g.match, ...(results[i] ?? { visitors: 0, conversions: 0 }) })),
      };
    },
    async funnels(siteId, period) {
      const range = await rangeOf(siteId, period);
      const list = await funnels.list(siteId);
      const counts = await Promise.all(list.map((f) => stats.funnel(siteId, range, f.steps, f.windowDays)));
      return {
        period: resolved(range),
        funnels: list.map((f, i) => ({
          id: f.id,
          name: f.name,
          windowDays: f.windowDays,
          avgCompletionMs: counts[i]!.avgCompletionMs,
          steps: f.steps.map((s, j) => ({ name: s.name, kind: s.kind, match: s.match, visitors: counts[i]!.reached[j] ?? 0 })),
        })),
      };
    },
    async events(siteId, period, limit) {
      const range = await rangeOf(siteId, period);
      return { period: resolved(range), rows: await stats.eventNames(siteId, range, limit) };
    },
    async eventPropertyKeys(siteId, period, event, limit) {
      const range = await rangeOf(siteId, period);
      return { period: resolved(range), keys: await stats.eventPropertyKeys(siteId, range, event, limit) };
    },
    async eventPropertyValues(siteId, period, event, property, limit) {
      const range = await rangeOf(siteId, period);
      return { period: resolved(range), rows: await stats.eventProperty(siteId, range, event, property, limit) };
    },
    async revenue(siteId, period, by, limit) {
      const at = now();
      const range = await rangeOf(siteId, period, at);
      const [current, previous, summary] = await Promise.all([stats.revenueSummary(siteId, range), stats.revenueSummary(siteId, previousRange(range, at)), stats.summary(siteId, range)]);
      const attribution = current.currency ? await stats.attribution(siteId, range, by, current.currency, limit) : [];
      return { period: resolved(range), current: money(current), previous: money(previous), visitors: summary.visitors, attribution };
    },
    async visitors(siteId, period, limit) {
      const range = await rangeOf(siteId, period);
      return { period: resolved(range), visitors: await stats.visitors(siteId, range, limit, 0) };
    },
    async live(siteId, feedLimit) {
      if (!live) return null;
      const snap = await live().snapshot(siteId, now(), { pageLimit: LIVE_PAGE_LIMIT, feedLimit: Math.min(feedLimit, MAX_FEED_LIMIT) });
      return {
        ...snap,
        feed: snap.feed.map(({ ts, type, name, path, referrer, country, device, browser, visitor, visitorId, person }) => ({
          ts, type, name, path, referrer, country, device, browser, visitor, visitorId, ...(person ? { person: person.name } : {}),
        })),
      };
    },
    async notes(siteId, period) {
      const range = await rangeOf(siteId, period);
      const list = await notes.list(siteId, dayIn(range.start.getTime(), range.timeZone), dayIn(range.end.getTime() - 1, range.timeZone));
      return { period: resolved(range), notes: list.map(({ id, day, text }) => ({ id, day, text })) };
    },
    async googleSearch(siteId, period, limit) {
      if (!searchConsole) return { status: "not_available" };
      const at = now();
      const [source, range] = await Promise.all([searchConsole(siteId), rangeOf(siteId, period, at)]);
      return googleSearchReport(source, range, previousRange(range, at), limit);
    },
  };
}

export interface WriterDeps {
  goals: Pick<GoalStore, "create">;
  funnels: Pick<FunnelStore, "create">;
  notes: Pick<NoteStore, "add" | "list">;
  /** "Today" for a note is today in the site's time zone. */
  timeZoneOf?: TimeZoneOf;
  now?: () => Date;
}

/**
 * The MCP server's write port: the dashboard's own validation and stores, so a goal made by an AI
 * follows the same rules as one made in the form. It only ever adds.
 */
export function createAnalyticsWriter({ goals, funnels, notes, timeZoneOf = utc, now = () => new Date() }: WriterDeps): AnalyticsWriter {
  return {
    async createGoal(siteId, input) {
      const parsed = parseGoalInput(input);
      if (!parsed.ok) return parsed;
      const r = await goals.create(siteId, parsed.value);
      if (!r.ok) return { ok: false, error: GOAL_CREATE_ERRORS[r.error] };
      const { id, name, kind, match } = r.goal;
      return { ok: true, value: { id, name, kind, match } };
    },
    async createFunnel(siteId, input) {
      const parsed = parseFunnelSteps(input);
      if (!parsed.ok) return parsed;
      const r = await funnels.create(siteId, parsed.value);
      if (!r.ok) return { ok: false, error: FUNNEL_CREATE_ERRORS[r.error] };
      const { id, name, steps, windowDays } = r.funnel;
      return { ok: true, value: { id, name, windowDays, steps: steps.map(({ name, kind, match }) => ({ name, kind, match })) } };
    },
    async addNote(siteId, input) {
      const parsed = parseNoteInput({ day: input.day ?? dayIn(now().getTime(), await timeZoneOf(siteId)), text: input.text });
      if (!parsed.ok) return parsed;
      const { day, text } = parsed.value;
      // A retried deploy step or a repeated AI call must not stack the same note twice.
      const same = (await notes.list(siteId, day, day)).find((n) => n.text === text);
      if (same) return { ok: true, value: { note: { id: same.id, day, text }, existed: true } };
      const r = await notes.add(siteId, parsed.value);
      if (!r.ok) return { ok: false, error: NOTE_LIMIT_ERROR };
      return { ok: true, value: { note: { id: r.note.id, day: r.note.day, text: r.note.text }, existed: false } };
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
    // Same rule as the dashboard (lib/site-access.ts): viewers cannot change a site.
    memberAccess: async (workspaceId, userId) => {
      const ws = await auth.findWorkspace(workspaceId, userId);
      return ws ? (ws.role === "viewer" ? "view" : "edit") : null;
    },
  };
}

export function createAuthenticator(tokens: Pick<AccessTokenService, "verify">, oauth?: { verifyAccessToken(secret: string): Promise<TokenPrincipal | null> }): Authenticator {
  return {
    async verify(secret) {
      // OAuth access tokens (lb_oat_) come from "Sign in" in Claude.ai and other clients; lb_at_ ones are pasted.
      const p = oauth && secret.startsWith("lb_oat_") ? await oauth.verifyAccessToken(secret) : await tokens.verify(secret);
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
  invalid_scope: "Choose what the token can do.",
  too_many_tokens: "This workspace has 50 active tokens. Revoke one first.",
};
export const tokenErrorMessage = (e: CreateError) => MESSAGES[e];

/** The app's public address, as people and MCP clients reach it. */
export const appUrl = (env: Env = process.env) => (env.LOGBEAM_APP_URL || "https://app.logbeam.io").replace(/\/+$/, "");

/** Public URL of the MCP endpoint, shown in setup instructions. */
export function mcpUrl(env: Env = process.env): string {
  return `${appUrl(env)}/api/mcp`;
}

/** Public URL of the notes endpoint for deploy pipelines. */
export function notesApiUrl(env: Env = process.env): string {
  return `${appUrl(env)}/api/v1/notes`;
}

/** The access levels offered when creating a token, in the order shown. */
export const ACCESS_CHOICES: { value: AccessLevel; label: string; help: string }[] = [
  { value: "read", label: "Read only", help: "Answers questions about traffic, goals, revenue and more. Changes nothing." },
  { value: "write", label: "Read and add", help: "Can also add goals, funnels and chart notes when you ask. Never deletes or edits anything." },
  { value: "notes", label: "Notes only", help: "For deploy pipelines. Adds chart notes like \"Deployed v2.3\" and reads nothing." },
];
const ACCESS_LABEL = Object.fromEntries(ACCESS_CHOICES.map((c) => [c.value, c.label])) as Record<AccessLevel, string>;

export function parseAccess(value: unknown): AccessLevel | undefined {
  return isAccessLevel(value) ? value : undefined;
}

/** Label for a token's scopes, as shown in the token list. */
export function accessLabel(scopes: readonly Scope[]): string {
  const level = accessLevelOf(scopes);
  return level ? ACCESS_LABEL[level] : scopes.join(", ");
}

/** Whether a token with these scopes can add anything. */
export const canAdd = (scopes: readonly Scope[]) => scopes.some((s) => !ACCESS_LEVELS.read.includes(s));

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
