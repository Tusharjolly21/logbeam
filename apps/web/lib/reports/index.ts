import "server-only";
import { auth } from "../auth";
import { emailBaseUrl } from "../auth-emails";
import { poolFor } from "../db";
import { mail } from "../mail";
import { siteStore } from "../sites";
import { getStatsSource } from "../stats";
import { MemoryReportStore, type RecipientLookup } from "./memory-store";
import { PostgresReportStore } from "./postgres-store";
import { createReportRunner, type ReportRunner } from "./runner";
import type { ReportStore } from "./types";

export { REPORT_FREQUENCIES, isReportFrequency, type ReportFrequency, type ReportSubscription } from "./types";
export { nextSendTime } from "./period";
export { previewReport } from "./runner";
export { isTokenShaped } from "./token";

const g = globalThis as unknown as { __logbeamReportStore?: ReportStore };

/** Demo mode: the same membership rule as the Postgres join, read from the auth and site stores. */
const memoryLookup: RecipientLookup = async (userId, siteId) => {
  const [user, site] = await Promise.all([auth().store.findUserById(userId), siteStore().getById(siteId)]);
  if (!user || !site || !(await auth().store.findWorkspace(site.workspaceId, userId))) return null;
  return { email: user.email, site: { id: site.id, name: site.name, domain: site.domain, timezone: site.timezone } };
};

/** Postgres when DATABASE_URL is set (apply db/postgres/021_email_reports.sql); in memory in demo mode. */
export function reportStore(env: NodeJS.ProcessEnv = process.env): ReportStore {
  if (g.__logbeamReportStore) return g.__logbeamReportStore;
  if (env.DATABASE_URL) g.__logbeamReportStore = new PostgresReportStore(poolFor(env.DATABASE_URL));
  else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamReportStore = new MemoryReportStore(memoryLookup);
  else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamReportStore;
}

/** Sends the reports that are due. Run hourly by /api/cron/email-reports. */
export function reportRunner(env: NodeJS.ProcessEnv = process.env): ReportRunner {
  const { mailer, replyTo } = mail();
  return createReportRunner({
    store: reportStore(env),
    stats: getStatsSource(env),
    mailer,
    replyTo,
    baseUrl: () => emailBaseUrl(env),
    onError: (err, what) => console.error(`[email-reports] ${what} failed`, err),
  });
}
