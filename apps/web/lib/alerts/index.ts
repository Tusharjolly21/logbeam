import "server-only";
import { randomBytes } from "node:crypto";
import { createMemoryRateLimiter } from "@logbeam/mcp";
import { createSecretBox, parseSecretKey, type SecretBox } from "@logbeam/sites";
import { extraAlertRecipients } from "../alert-emails";
import { auth } from "../auth";
import { emailBaseUrl } from "../auth-emails";
import { poolFor } from "../db";
import { mail } from "../mail";
import { accessTokens } from "../mcp";
import { createAuthenticator } from "../mcp-core";
import { spanRange } from "../range";
import { siteStore } from "../sites";
import { getStatsSource } from "../stats";
import { loadExplanation } from "../insights/load";
import { createAlertsApi } from "./api";
import { createAlert } from "./create";
import { createAlertDelivery } from "./deliver";
import { createAlertEngine } from "./engine";
import { createMemoryAlertStore } from "./memory-store";
import { createPostgresAlertStore } from "./postgres-store";
import type { AlertStore } from "./types";
import { nodeResolver, type AlertInput } from "./validate";

type Handler = (req: Request) => Promise<Response>;
const g = globalThis as unknown as { __logbeamAlerts?: { store: AlertStore; box: SecretBox | null }; __logbeamAlertsApi?: Handler };

/**
 * Postgres when DATABASE_URL is set (apply db/postgres/030_traffic_alerts.sql), memory in demo mode. Slack and webhook
 * URLs are sealed with LOGBEAM_SECRETS_KEY; without it only email alerts can be added. Demo mode uses a throwaway key.
 */
function alerts(env: NodeJS.ProcessEnv = process.env) {
  if (!g.__logbeamAlerts) {
    if (env.DATABASE_URL) {
      const key = parseSecretKey(env.LOGBEAM_SECRETS_KEY);
      g.__logbeamAlerts = { store: createPostgresAlertStore(poolFor(env.DATABASE_URL)), box: key ? createSecretBox(key) : null };
    } else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamAlerts = { store: createMemoryAlertStore(), box: createSecretBox(randomBytes(32)) };
    else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  }
  return g.__logbeamAlerts;
}

/** The checking job behind /api/cron/traffic-alerts. */
export function trafficAlerts() {
  const { store, box } = alerts();
  const { mailer, replyTo } = mail();
  return createAlertEngine({
    store,
    async visitors(siteId, start, end) {
      const timeZone = (await siteStore().getById(siteId))?.timezone ?? "UTC";
      return (await getStatsSource().summary(siteId, spanRange(start, end, timeZone))).visitors;
    },
    async explain(siteId, current, previous) {
      const timeZone = (await siteStore().getById(siteId))?.timezone ?? "UTC";
      return loadExplanation(getStatsSource(), siteId, spanRange(current.start, current.end, timeZone), spanRange(previous.start, previous.end, timeZone));
    },
    async site(siteId) {
      const s = await siteStore().getById(siteId);
      return s ? { id: s.id, domain: s.domain, workspaceId: s.workspaceId } : null;
    },
    deliver: createAlertDelivery({
      mailer,
      ...(replyTo ? { replyTo } : {}),
      recipients: async (workspaceId) => (await auth().store.listWorkspaceAdmins(workspaceId)).map((u) => u.email),
      extras: extraAlertRecipients,
      box,
      baseUrl: () => emailBaseUrl(process.env),
      resolve: nodeResolver(),
    }),
    onError: (err, alertId) => console.error(`[alerts] alert ${alertId} failed`, err),
  });
}

/** /api/v1/alerts. 60 requests a minute per token. */
export function alertsApi(): Handler {
  if (!g.__logbeamAlertsApi) {
    const { store, box } = alerts();
    g.__logbeamAlertsApi = createAlertsApi({ auth: createAuthenticator(accessTokens()), store, box, limiter: createMemoryRateLimiter(60) });
  }
  return g.__logbeamAlertsApi;
}

/** For the site's Alerts settings screen: callers check the site and the person's role first. */
export function siteAlerts() {
  const { store, box } = alerts();
  return {
    /** Slack and webhook alerts need LOGBEAM_SECRETS_KEY to seal their URLs. */
    urlChannels: box !== null,
    list: (siteId: string) => store.list(siteId),
    add: (siteId: string, input: AlertInput) => createAlert(store, box, siteId, input),
    remove: (siteId: string, id: string) => store.remove(siteId, id),
  };
}
