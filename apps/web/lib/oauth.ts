import "server-only";
import { createPostgresLimiter, type Limiter } from "@logbeam/auth";
import type { OAuthService } from "@logbeam/oauth";
import { auth } from "./auth";
import { poolFor } from "./db";
import { createWorkspaceDirectory } from "./mcp-core";
import { createOAuthFromEnv, REGISTER_LIMIT } from "./oauth-core";
import { siteStore } from "./sites";

const g = globalThis as unknown as { __logbeamOAuth?: OAuthService; __logbeamOAuthRegisterLimiter?: Limiter };

/** One OAuth service per server process, kept across dev hot reloads. */
export function oauth(): OAuthService {
  g.__logbeamOAuth ??= createOAuthFromEnv(createWorkspaceDirectory(siteStore(), auth().store));
  return g.__logbeamOAuth;
}

/** Shared across server processes through Postgres; in memory (allow all) in demo mode. */
export function registerLimiter(env: NodeJS.ProcessEnv = process.env): Limiter {
  g.__logbeamOAuthRegisterLimiter ??= env.DATABASE_URL
    ? createPostgresLimiter(poolFor(env.DATABASE_URL), { name: "oauth-register", max: REGISTER_LIMIT, windowMs: 60 * 60 * 1000 })
    : { take: async () => true, allow: async () => true, fail: async () => {}, reset: async () => {} };
  return g.__logbeamOAuthRegisterLimiter;
}
