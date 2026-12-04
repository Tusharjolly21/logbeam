import { createMemorySiteStore, createPostgresSiteStore, type SiteError, type SiteStore } from "@logbeam/sites";
import { poolFor } from "./db";

type Env = Record<string, string | undefined>;

/** Postgres when DATABASE_URL is set (apply db/postgres/002_sites.sql), memory in demo mode. */
export function createSiteStoreFromEnv(env: Env = process.env): SiteStore {
  if (env.DATABASE_URL) return createPostgresSiteStore(poolFor(env.DATABASE_URL));
  if (env.LOGBEAM_DEMO_DATA === "1") return createMemorySiteStore();
  throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
}

/**
 * How many sites a workspace may have. Placeholder until @logbeam/billing lands, which will
 * supply entitlement.sites per workspace. Override with LOGBEAM_MAX_SITES; 5 matches the trial.
 */
export async function siteLimit(_workspaceId: string, env: Env = process.env): Promise<number> {
  const n = Number(env.LOGBEAM_MAX_SITES);
  return Number.isInteger(n) && n >= 0 ? n : 5;
}

const MESSAGES: Record<SiteError, string> = {
  invalid_domain: "Enter a domain like example.com.",
  invalid_name: "Name must be 1 to 100 characters.",
  invalid_mode: "Pick a tracking mode.",
  invalid_origins: "Check the allowed origins.",
  domain_taken: "This workspace already has a site with that domain.",
  site_limit: "Your plan's site limit is reached.",
  not_found: "Site not found.",
};

export function siteErrorMessage(error: SiteError, detail?: string): string {
  return detail ?? MESSAGES[error];
}

/** Script URL shown in install snippets; override for self-hosting. */
export function scriptUrl(env: Env = process.env): string {
  return env.LOGBEAM_SCRIPT_URL || "https://cdn.logbeam.io/script.js";
}
