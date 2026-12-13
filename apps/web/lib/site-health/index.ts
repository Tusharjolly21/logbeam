import "server-only";
import { createMemorySiteSignalStore, createPostgresSiteSignalStore, type SiteSignalStore } from "@logbeam/sites";
import { extraAlertRecipients } from "../alert-emails";
import { auth } from "../auth";
import { emailBaseUrl } from "../auth-emails";
import { emailLogo } from "../brand/files";
import { poolFor } from "../db";
import { readInstallStatus } from "../install-status";
import { mail } from "../mail";
import { clickHouseClient } from "../clickhouse-client";
import { siteStore } from "../sites";
import { ClickHouseActivity, MemoryActivity } from "./activity";
import { currentRefusals, tagNeedsIds } from "./assess";
import { chooseNotice, type HealthSiteInfo, type SiteHealthNotice } from "./notice";
import { createHealthDelivery } from "./deliver";
import { createMemoryIncidentStore, createPostgresIncidentStore } from "./incidents";
import { createHealthMonitor } from "./monitor";
import type { ActivitySource, IncidentStore } from "./types";

export type { HealthText } from "./text";

const g = globalThis as unknown as { __logbeamSiteHealth?: { signals: SiteSignalStore; incidents: IncidentStore } };

/** Postgres when DATABASE_URL is set (apply db/postgres/034_site_health.sql), memory in demo mode. */
function stores(env: NodeJS.ProcessEnv = process.env) {
  if (!g.__logbeamSiteHealth) {
    if (env.DATABASE_URL) {
      const db = poolFor(env.DATABASE_URL);
      g.__logbeamSiteHealth = { signals: createPostgresSiteSignalStore(db), incidents: createPostgresIncidentStore(db) };
    } else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamSiteHealth = { signals: createMemorySiteSignalStore(), incidents: createMemoryIncidentStore() };
    else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  }
  return g.__logbeamSiteHealth;
}

/**
 * ClickHouse when CLICKHOUSE_URL is set, read-only with a minute per query: the grouped read covers every site's last
 * 8 days, which takes longer than the dashboard's 5-second budget on a big install. Sample data never stops, so demo
 * mode has nothing to report.
 */
function activity(env: NodeJS.ProcessEnv = process.env): ActivitySource {
  if (env.CLICKHOUSE_URL) return new ClickHouseActivity(clickHouseClient(env, { timeoutMs: 60_000, readonly: true }));
  return MemoryActivity.of([]);
}

/** The checking job behind /api/cron/site-health. */
export function siteHealthMonitor() {
  const { signals, incidents } = stores();
  const { mailer, replyTo } = mail();
  return createHealthMonitor({
    activity: activity(),
    signals,
    incidents,
    async site(siteId) {
      const s = await siteStore().getById(siteId);
      return s ? { id: s.id, domain: s.domain, workspaceId: s.workspaceId, timezone: s.timezone || "UTC" } : null;
    },
    notify: createHealthDelivery({
      mailer,
      ...(replyTo ? { replyTo } : {}),
      recipients: async (workspaceId) => (await auth().store.listWorkspaceAdmins(workspaceId)).map((u) => u.email),
      extras: extraAlertRecipients,
      baseUrl: () => emailBaseUrl(process.env),
      logo: emailLogo,
    }),
    onError: (err, siteId) => console.error(`[site-health] site ${siteId} failed`, err),
  });
}

export type { HealthSiteInfo, SiteHealthNotice } from "./notice";
export { DISMISS_MAX_AGE_S, dismissCookieName, isDismissed, withDismissed } from "./dismiss";

/**
 * The notice for a site's dashboard, or null when all is well (see chooseNotice). Never throws: a health read that
 * fails must not take the dashboard with it. The last counted visit is only read when there are fresh refusals.
 */
export async function readSiteHealth(site: HealthSiteInfo, now = new Date()): Promise<SiteHealthNotice | null> {
  try {
    const { signals, incidents } = stores();
    const [incident, list] = await Promise.all([incidents.get(site.id), signals.list(site.id)]);
    let lastEventAt: Date | null = null;
    if (!(incident && !incident.resolvedAt) && currentRefusals(list, null, now).length > 0) {
      const status = await readInstallStatus(site.id, now);
      lastEventAt = status?.lastEventAt ? new Date(status.lastEventAt) : null;
    }
    return chooseNotice({ site, incident, signals: list, lastEventAt, now });
  } catch (e) {
    console.error("[site-health] read failed", e);
    return null;
  }
}

/**
 * Whether a Product mode site's tag still sends no visitor ids, for the setup pages: they fold the fix into the setup
 * prompt instead of showing the notice. False when it can't be read, like the notice.
 */
export async function readTagOutdated(site: { id: string; mode: string }, now = new Date()): Promise<boolean> {
  if (site.mode !== "product") return false;
  try {
    return tagNeedsIds(site.mode, await stores().signals.list(site.id), now);
  } catch (e) {
    console.error("[site-health] tag read failed", e);
    return false;
  }
}
