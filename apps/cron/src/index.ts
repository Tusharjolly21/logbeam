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

/** Each schedule (as written in wrangler.jsonc) and the route it runs. */
export const JOBS: Readonly<Record<string, string>> = {
  // Plan retention and deleted sites' events, daily at 03:17 UTC, off the busy top of the hour.
  "17 3 * * *": "/api/cron/retention",
  // 80% and 100% quota emails, hourly.
  "5 * * * *": "/api/cron/usage-alerts",
  // Weekly and monthly email reports, hourly: each goes out at 8 AM in its site's time zone.
  "35 * * * *": "/api/cron/email-reports",
  // Traffic spike and drop alerts, every 10 minutes.
  "*/10 * * * *": "/api/cron/traffic-alerts",
  // Warehouse export, hourly: each finished UTC day is written once, failures are tried again the next hour.
  "45 * * * *": "/api/cron/warehouse-export",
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
    const path = JOBS[controller.cron];
    if (!path) throw new Error(`cron: no job for schedule "${controller.cron}"`);
    console.log(`cron: ${path} ${await runJob(path, env)}`);
  },
};
