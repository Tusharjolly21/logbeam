/**
 * LogBeam measuring logbeam.io itself ("dogfooding"). The tags load only where this app runs as logbeam.io, so a
 * self-hosted copy, a preview build or local development never sends its visitors' page views to LogBeam Cloud.
 */

type Env = Record<string, string | undefined>;

/** The logbeam.io site's public project key, as its Install page gives it. Public by design (it sits in the page). */
export const OWN_SITE_KEY = "lb_live_fnBXE_vcILRpBvmu0qeLnSlN";

/** The tracking script, then the add-ons: page speed, scroll depth and site problems (404s, rage clicks, forms left). */
export const OWN_SITE_SCRIPT = "https://cdn.logbeam.io/script.js";
export const OWN_SITE_ADDONS = ["https://cdn.logbeam.io/vitals.js", "https://cdn.logbeam.io/scroll.js", "https://cdn.logbeam.io/problems.js"] as const;

/** The only hosts the logbeam.io site accepts events from. */
const OWN_HOSTS: ReadonlySet<string> = new Set(["logbeam.io", "www.logbeam.io"]);

/** True when this app is logbeam.io (LOGBEAM_APP_URL, set at build time and at run time in production). */
export function ownAnalyticsEnabled(env: Env): boolean {
  const raw = env.LOGBEAM_APP_URL;
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && OWN_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}
