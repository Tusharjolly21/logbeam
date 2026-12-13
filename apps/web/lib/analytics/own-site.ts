/**
 * LogBeam measuring logbeam.io itself ("dogfooding"). The tracker runs only where this app runs as logbeam.io, so
 * a self-hosted copy, a preview build or local development never sends its visitors' page views to LogBeam Cloud.
 */

type Env = Record<string, string | undefined>;

/** The logbeam.io site's public project key, as its Install page gives it. Public by design (it sits in the page). */
export const OWN_SITE_KEY = "lb_live_fnBXE_vcILRpBvmu0qeLnSlN";

/**
 * The logbeam.io site is in Product mode, so its tracker keeps a random visitor id in the browser: visits then join
 * up with sign-ups and purchases, and the collector never has to fall back to daily ids (which also raised the
 * "your tag needs data-mode=product" notice on logbeam.io's own dashboard). The privacy policy lists the storage.
 */
export const OWN_COLLECTION_MODE = "product" as const;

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

/**
 * Inside the app, which path segment holds an id or a secret, and the name it is reported under. Every
 * customer's dashboard then rolls up into one readable page ("/dashboard/:site/settings"), and share or recap
 * tokens never reach analytics. Mirrors the dynamic routes under app/ ([siteId], [goalId], [token]...).
 */
const ID_SEGMENTS: ReadonlyArray<{ under: readonly string[]; as: string }> = [
  { under: ["dashboard"], as: ":site" },
  { under: ["dashboard", ":site", "goals"], as: ":goal" },
  { under: ["dashboard", ":site", "launch"], as: ":launch" },
  { under: ["dashboard", ":site", "people"], as: ":person" },
  { under: ["dashboard", ":site", "visitors"], as: ":visitor" },
  { under: ["share"], as: ":token" },
  { under: ["recap"], as: ":token" },
];

/** "/dashboard/3e46a7…/goals/9b1…" → "/dashboard/:site/goals/:goal". Public pages (docs, glossary...) stay as they are. */
export function ownPagePath(path: string): string {
  const segments = path.split("/").slice(1);
  for (let i = 0; i < segments.length; i++) {
    const before = segments.slice(0, i);
    const rule = ID_SEGMENTS.find((r) => r.under.length === i && r.under.every((s, j) => s === before[j]));
    if (rule && segments[i]) segments[i] = rule.as;
  }
  return `/${segments.join("/")}`;
}

/** A full address with its path cleaned (see ownPagePath). Query and #fragment stay: #logbeam=ignore is read from it. */
export function ownPageUrl(href: string): string {
  const url = new URL(href);
  url.pathname = ownPagePath(url.pathname);
  return url.href;
}
