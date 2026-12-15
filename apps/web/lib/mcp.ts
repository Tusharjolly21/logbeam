import "server-only";
import type { AccessTokenService } from "@logbeam/access-tokens";
import { createMcpHandler, createMemoryRateLimiter } from "@logbeam/mcp";
import { auth } from "./auth";
import { createAccessTokensFromEnv, createAnalyticsReader, createAnalyticsWriter, createAuthenticator, createSiteCatalog, createWorkspaceDirectory } from "./mcp-core";
import { siteStore } from "./sites";
import { getCrawlerStats } from "./crawlers";
import { searchSourceFor } from "./search-console/read";
import { getFunnelStore } from "./funnels";
import { getGoalStore } from "./goals";
import { getNoteStore } from "./notes";
import { createNotesApi } from "./notes-api";
import { createStatsApi } from "./stats-api";
import { createExclusionsApi } from "./exclusions-api";
import { getExclusionStore } from "./exclusions";
import { getStatsSource } from "./stats";
import type { RealtimeSource } from "./realtime/types";
import { oauth } from "./oauth";
import { resourceMetadataUrl } from "./oauth-core";

// One token service and MCP handler per server process, kept across dev hot reloads.
type Handler = (req: Request) => Promise<Response>;
const g = globalThis as unknown as { __logbeamTokens?: AccessTokenService; __logbeamMcp?: Handler; __logbeamNotesApi?: Handler; __logbeamStatsApi?: (req: Request, report: string) => Promise<Response>; __logbeamExclusionsApi?: Handler };

export function accessTokens(): AccessTokenService {
  g.__logbeamTokens ??= createAccessTokensFromEnv(createWorkspaceDirectory(siteStore(), auth().store));
  return g.__logbeamTokens;
}

/**
 * The Realtime view's source, loaded on first use: the live modules (and the persons module they reach) stay out of
 * this module's import graph, so loading the MCP and API routes, and the Worker's startup, do no extra work.
 */
const liveSource: RealtimeSource = { snapshot: async (...args) => (await import("./realtime")).getRealtimeSource().snapshot(...args) };

/** Each site's own time zone, so MCP answers count days the way its dashboard does. */
const timeZoneOf = async (siteId: string) => (await siteStore().getById(siteId))?.timezone ?? "UTC";
const reader = () => createAnalyticsReader({ stats: getStatsSource(), goals: getGoalStore(), funnels: getFunnelStore(), notes: getNoteStore(), crawlers: getCrawlerStats(), searchConsole: searchSourceFor, live: () => liveSource, timeZoneOf });
const writer = () => createAnalyticsWriter({ goals: getGoalStore(), funnels: getFunnelStore(), notes: getNoteStore(), timeZoneOf });

export function mcpHandler(): Handler {
  g.__logbeamMcp ??= createMcpHandler({
    auth: createAuthenticator(accessTokens(), oauth()),
    reader: reader(),
    writer: writer(),
    sites: createSiteCatalog(siteStore()),
    resourceMetadataUrl: resourceMetadataUrl(),
  });
  return g.__logbeamMcp;
}

/** POST /api/v1/notes for deploy pipelines. 30 notes a minute per token is plenty for any pipeline. */
export function notesApi(): Handler {
  g.__logbeamNotesApi ??= createNotesApi({ auth: createAuthenticator(accessTokens()), writer: writer(), limiter: createMemoryRateLimiter(30) });
  return g.__logbeamNotesApi;
}

/** GET /api/v1/stats/* and /api/v1/sites. 600 requests an hour per token, like Plausible's default. */
export function statsApi(): (req: Request, report: string) => Promise<Response> {
  g.__logbeamStatsApi ??= createStatsApi({ auth: createAuthenticator(accessTokens()), reader: reader(), sites: createSiteCatalog(siteStore()), limiter: createMemoryRateLimiter(600, 3_600_000) });
  return g.__logbeamStatsApi;
}

/** /api/v1/exclusions for scripts that keep a site's exclusion rules up to date. 60 calls a minute per token. */
export function exclusionsApi(): Handler {
  g.__logbeamExclusionsApi ??= createExclusionsApi({ auth: createAuthenticator(accessTokens()), store: getExclusionStore(), limiter: createMemoryRateLimiter(60) });
  return g.__logbeamExclusionsApi;
}
