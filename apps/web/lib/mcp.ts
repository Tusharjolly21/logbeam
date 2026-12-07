import "server-only";
import type { AccessTokenService } from "@logbeam/access-tokens";
import { createMcpHandler } from "@logbeam/mcp";
import { auth } from "./auth";
import { createAccessTokensFromEnv, createAnalyticsReader, createAuthenticator, createSiteCatalog, createWorkspaceDirectory } from "./mcp-core";
import { siteStore } from "./sites";
import { getCrawlerStats } from "./crawlers";
import { getFunnelStore } from "./funnels";
import { getGoalStore } from "./goals";
import { getStatsSource } from "./stats";

// One token service and MCP handler per server process, kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamTokens?: AccessTokenService; __logbeamMcp?: (req: Request) => Promise<Response> };

export function accessTokens(): AccessTokenService {
  g.__logbeamTokens ??= createAccessTokensFromEnv(createWorkspaceDirectory(siteStore(), auth().store));
  return g.__logbeamTokens;
}

export function mcpHandler(): (req: Request) => Promise<Response> {
  g.__logbeamMcp ??= createMcpHandler({
    auth: createAuthenticator(accessTokens()),
    reader: createAnalyticsReader({ stats: getStatsSource(), goals: getGoalStore(), funnels: getFunnelStore(), crawlers: getCrawlerStats() }),
    sites: createSiteCatalog(siteStore()),
  });
  return g.__logbeamMcp;
}
