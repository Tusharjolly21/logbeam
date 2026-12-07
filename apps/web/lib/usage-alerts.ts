import "server-only";
import { createMemoryUsageAlertStore, createPostgresUsageAlertStore, createUsageAlerts, type UsageAlerts } from "@logbeam/billing";
import { auth } from "./auth";
import { emailBaseUrl } from "./auth-emails";
import { billing } from "./billing";
import { poolFor } from "./db";
import { mail } from "./mail";
import { createUsageAlertNotifier } from "./usage-emails";

const g = globalThis as unknown as { __logbeamUsageAlerts?: UsageAlerts | null };

/**
 * The 80% and 100% quota emails. Null on self-hosted builds (no plans, no limits).
 * Checked on every dashboard load (after the response) and by the hourly job at /api/cron/usage-alerts.
 */
export function usageAlerts(): UsageAlerts | null {
  if (g.__logbeamUsageAlerts !== undefined) return g.__logbeamUsageAlerts;
  const env = process.env;
  const b = billing();
  if (!b.enabled) return (g.__logbeamUsageAlerts = null);
  const pg = env.DATABASE_URL ? createPostgresUsageAlertStore(poolFor(env.DATABASE_URL)) : null;
  const { mailer, replyTo } = mail();
  g.__logbeamUsageAlerts = createUsageAlerts({
    status: b.service.getStatus,
    store: pg ?? createMemoryUsageAlertStore(),
    workspaces: async () => (pg ? pg.listWorkspaceIds() : []),
    notifier: createUsageAlertNotifier({
      mailer,
      replyTo,
      baseUrl: () => emailBaseUrl(env),
      recipients: async (workspaceId) => (await auth().store.listWorkspaceAdmins(workspaceId)).map((u) => u.email),
    }),
    onError: (err, workspaceId) => console.error(`[billing] usage alert for ${workspaceId} failed`, err),
  });
  return g.__logbeamUsageAlerts;
}
