import "server-only";
import { randomBytes } from "node:crypto";
import { createSecretBox, parseSecretKey } from "@logbeam/sites";
import { poolFor } from "../db";
import { createGoogleClient, GOOGLE_ENDPOINTS, type GoogleEndpoints } from "./google";
import { createSearchConsole, type SearchConsoleService } from "./service";
import { stateKey } from "./state";
import { createMemorySearchConsoleStore, createPostgresSearchConsoleStore } from "./stores";

export type { Availability, SearchConsoleService } from "./service";

type Env = Record<string, string | undefined>;
const g = globalThis as unknown as { __logbeamSearchConsole?: SearchConsoleService };

/** The callback address to register in the Google Cloud OAuth client. */
export const GOOGLE_CALLBACK_PATH = "/api/google/callback";

export function googleRedirectUri(env: Env): string {
  const base = (env.LOGBEAM_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${GOOGLE_CALLBACK_PATH}`;
}

/**
 * Google's addresses. LOGBEAM_GOOGLE_ENDPOINTS (JSON) swaps them for a fake Google in local end-to-end runs; it is
 * ignored in production, so a stray variable can never send tokens anywhere else.
 */
export function googleEndpoints(env: Env): GoogleEndpoints {
  if (env.NODE_ENV === "production" || !env.LOGBEAM_GOOGLE_ENDPOINTS) return GOOGLE_ENDPOINTS;
  return { ...GOOGLE_ENDPOINTS, ...(JSON.parse(env.LOGBEAM_GOOGLE_ENDPOINTS) as Partial<GoogleEndpoints>) };
}

/**
 * Search Console connections: Postgres (db/postgres/035_search_console.sql) when DATABASE_URL is set, memory in demo
 * mode. Connecting needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and LOGBEAM_SECRETS_KEY; without them the settings page
 * says so and the report shows how to connect.
 */
export function searchConsole(env: Env = process.env): SearchConsoleService {
  if (!g.__logbeamSearchConsole) {
    const demo = !env.DATABASE_URL && env.LOGBEAM_DEMO_DATA === "1";
    if (!env.DATABASE_URL && !demo) throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
    const key = parseSecretKey(env.LOGBEAM_SECRETS_KEY) ?? (demo ? randomBytes(32) : null);
    const google =
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? createGoogleClient({ clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, endpoints: googleEndpoints(env) }) : null;
    g.__logbeamSearchConsole = createSearchConsole({
      store: env.DATABASE_URL ? createPostgresSearchConsoleStore(poolFor(env.DATABASE_URL)) : createMemorySearchConsoleStore(),
      google,
      box: key ? createSecretBox(key) : null,
      stateKey: key ? stateKey(key) : null,
      redirectUri: googleRedirectUri(env),
    });
  }
  return g.__logbeamSearchConsole;
}
