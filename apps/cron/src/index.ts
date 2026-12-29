/**
 * LogBeam's scheduler on Cloudflare: a Cron Trigger Worker that calls the website's /api/cron routes
 * with CRON_SECRET, through a service binding (no trip over the public internet). Cloudflare marks
 * a run failed when the route does not answer 2xx, so a broken job shows in the Worker's logs.
 */

/** The website, bound as a service in wrangler.jsonc. */
export interface ServiceBinding {
  fetch(request: Request): Promise<Response>;
}

export interface CronEnv {
  WEB: ServiceBinding;
  CRON_SECRET?: string;
  /** Only names the host in the request URL; the service binding decides where it goes. */
  LOGBEAM_APP_URL?: string;
}

/**
 * Each schedule (as written in wrangler.jsonc) and the routes it runs, in order. Cloudflare allows few schedules per
 * Worker, so jobs on the same cadence share one.
 */
/** The hourly schedule every recurring job shares. */
export const HOURLY = "5 * * * *";

export const JOBS: Readonly<Record<string, readonly string[]>> = {
  // Plan retention and deleted sites' events, daily, in the same minute as the hourly run so the databases wake once.
  "5 3 * * *": ["/api/cron/retention"],
  // Everything else, once an hour in one go. Postgres (Neon) and ClickHouse Cloud both bill while awake and only
  // fall asleep after a few quiet minutes (ClickHouse after 15): a job every 10 minutes, or four jobs spread over the
  // hour, kept them awake around the clock. One run an hour lets them sleep the rest of it when no one is visiting.
  // - 80% and 100% quota emails.
  // - Weekly and monthly email reports: each goes out at 8 AM in its site's time zone (the first run after it).
  // - Warehouse export: each finished UTC day is written once, failures are tried again the next hour.
  // - Traffic spike and drop alerts, then site health (a live site that stopped counting, or whose visits are refused).
  [HOURLY]: ["/api/cron/usage-alerts", "/api/cron/email-reports", "/api/cron/warehouse-export", "/api/cron/traffic-alerts", "/api/cron/site-health"],
};

export async function runJob(path: string, env: CronEnv): Promise<string> {
  if (!env.CRON_SECRET) throw new Error("cron: CRON_SECRET is not set");
  const url = new URL(path, env.LOGBEAM_APP_URL || "https://logbeam.io");
  const res = await env.WEB.fetch(new Request(url, { method: "POST", headers: { authorization: `Bearer ${env.CRON_SECRET}` } }));
  const body = await res.text();
  if (!res.ok) throw new Error(`cron: ${path} answered ${res.status}: ${body.slice(0, 500)}`);
  return body;
}

export default {
  async scheduled(controller: { cron: string }, env: CronEnv): Promise<void> {
    const paths = JOBS[controller.cron];
    if (!paths) throw new Error(`cron: no job for schedule "${controller.cron}"`);
    // One failing job must not stop the others on its schedule; the run still fails, so Cloudflare shows it.
    const failures: string[] = [];
    for (const path of paths) {
      try {
        console.log(`cron: ${path} ${await runJob(path, env)}`);
      } catch (err) {
        console.error(err);
        failures.push(err instanceof Error ? err.message : String(err));
      }
    }
    if (failures.length) throw new Error(failures.join("; "));
  },
};
