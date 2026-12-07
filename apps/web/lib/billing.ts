import "server-only";
import { createClickHouseUsage, createPostgresSavedUsageStore, savingUsage, type UsageSource } from "@logbeam/billing";
import { clickHouseClient } from "./clickhouse-client";
import { createBillingFromEnv, statsUsage, type BillingRuntime } from "./billing-core";
import { poolFor } from "./db";
import { selfHostedSiteLimit } from "./sites-core";
import { selfHostedSeatLimit } from "./teams-core";
import { siteStore } from "./sites";
import { getStatsSource } from "./stats";

/** Sites whose events count toward a workspace's pooled usage. */
const sitesOf = (workspaceId: string) => siteStore().listSiteIds(workspaceId);

function countingUsage(env: NodeJS.ProcessEnv): UsageSource {
  if (!env.CLICKHOUSE_URL) return statsUsage(getStatsSource(env), sitesOf);
  const client = clickHouseClient(env, { timeoutMs: 15_000, readonly: true });
  return createClickHouseUsage({
    sitesOf,
    query: async (query, query_params) => (await client.query({ query, query_params, format: "JSONEachRow" })).json<Record<string, unknown>>(),
  });
}

/**
 * Counts usage, and with a database saves each count (018_workspace_usage.sql): the collector
 * enforces the hard cap from the saved count. The hourly usage-alerts job keeps every workspace's
 * count at most an hour old; page loads refresh it in between.
 */
function usageFromEnv(env: NodeJS.ProcessEnv): UsageSource {
  const counting = countingUsage(env);
  if (!env.DATABASE_URL) return counting;
  return savingUsage(counting, createPostgresSavedUsageStore(poolFor(env.DATABASE_URL)), {
    onError: (err, workspaceId) => console.error(`[billing] could not save usage for ${workspaceId}`, err),
  });
}

// One runtime per server process, kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamBilling?: BillingRuntime };

export function billing(): BillingRuntime {
  const env = process.env;
  g.__logbeamBilling ??= createBillingFromEnv(env, {
    db: env.DATABASE_URL ? poolFor(env.DATABASE_URL) : undefined,
    usage: usageFromEnv(env),
  });
  return g.__logbeamBilling;
}

/**
 * Billing status for a workspace, starting its trial first if it never had one (workspaces created before
 * billing existed). Null on self-hosted builds, which have no plans or limits.
 */
export async function workspaceBilling(workspaceId: string) {
  const b = billing();
  if (!b.enabled) return null;
  // Idempotent and cheap (INSERT ... ON CONFLICT DO NOTHING), so it is safe on every page load.
  await b.service.startTrial(workspaceId);
  return b.service.getStatus(workspaceId);
}

/** How many sites the workspace may have: the plan's limit on Cloud, LOGBEAM_MAX_SITES when self-hosted. */
export async function siteLimit(workspaceId: string): Promise<number> {
  const b = billing();
  if (!b.enabled) return selfHostedSiteLimit();
  await b.service.startTrial(workspaceId);
  return (await b.service.getEntitlement(workspaceId)).sites;
}

/**
 * How many people the workspace may have (members plus open invitations): the plan's seats on
 * Cloud, LOGBEAM_MAX_SEATS (or no limit) when self-hosted.
 */
export async function seatLimit(workspaceId: string): Promise<number | null> {
  const b = billing();
  if (!b.enabled) return selfHostedSeatLimit();
  await b.service.startTrial(workspaceId);
  return (await b.service.getEntitlement(workspaceId)).seats;
}
