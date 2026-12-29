import { createMemorySiteStore, createPostgresSiteStore, publishSiteChanges, type SiteDirectory, type SiteError, type SiteStore } from "@logbeam/sites";
import { poolFor } from "./db";
import { settingsPublisher } from "./site-settings-copy";

type Env = Record<string, string | undefined>;

/** Postgres when DATABASE_URL is set (apply db/postgres/002_sites.sql), telling the collector about changes; memory in demo mode. */
export function createSiteStoreFromEnv(env: Env = process.env): SiteStore & SiteDirectory {
  const url = env.DATABASE_URL;
  if (url) return publishSiteChanges(createPostgresSiteStore(poolFor(url)), () => settingsPublisher(url));
  if (env.LOGBEAM_DEMO_DATA === "1") return createMemorySiteStore();
  throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
}

/**
 * Site limit when billing is off (self-hosted). On LogBeam Cloud the plan decides: see siteLimit in lib/billing.ts.
 * Override with LOGBEAM_MAX_SITES; 5 matches the trial.
 */
export function selfHostedSiteLimit(env: Env = process.env): number {
  const n = Number(env.LOGBEAM_MAX_SITES);
  return Number.isInteger(n) && n >= 0 ? n : 5;
}

const MESSAGES: Record<SiteError, string> = {
  invalid_domain: "Enter a domain like example.com.",
  invalid_name: "Name must be 1 to 100 characters.",
  invalid_mode: "Pick a tracking mode.",
  invalid_origins: "Check the allowed origins.",
  invalid_timezone: "Pick a time zone from the list, like Europe/Berlin or UTC.",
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

/** Where the script sends events (its origin, without the /v1/events path); override for self-hosting. */
export function collectorUrl(env: Env = process.env): string {
  return env.LOGBEAM_COLLECTOR_URL || "https://collect.logbeam.io";
}

/** Where servers report AI crawler requests; override for self-hosting. */
export function crawlerUrl(env: Env = process.env): string {
  return env.LOGBEAM_CRAWLER_URL || "https://crawl.logbeam.io";
}

/** An optional add-on, served next to the script (vitals.js, scroll.js or problems.js in the same folder). */
export function addonScriptUrl(name: "vitals" | "scroll" | "problems", env: Env = process.env): string {
  return scriptUrl(env).replace(/[^/]*$/, `${name}.js`);
}
