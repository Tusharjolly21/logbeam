import "server-only";
import { createClickHouseUsage, type UsageSource } from "@logbeam/billing";
import { createClient } from "@clickhouse/client";
import { createBillingFromEnv, statsUsage, type BillingRuntime } from "./billing-core";
import { sharedPool } from "./db";
import { getStatsSource } from "./stats";

/**
 * Sites whose events count toward a workspace's usage. The dashboard still shows one site from env;
 * this becomes the sites store's listSiteIds(workspaceId) when per-workspace sites land.
 */
async function sitesOf(_workspaceId: string): Promise<string[]> {
  return [process.env.LOGBEAM_SITE_ID ?? "demo"];
}

function usageFromEnv(env: NodeJS.ProcessEnv): UsageSource {
  if (!env.CLICKHOUSE_URL) return statsUsage(getStatsSource(env), sitesOf);
  const client = createClient({
    url: env.CLICKHOUSE_URL,
    username: env.CLICKHOUSE_USER ?? "default",
    password: env.CLICKHOUSE_PASSWORD ?? "",
    database: env.CLICKHOUSE_DATABASE ?? "logbeam",
    request_timeout: 15_000,
    clickhouse_settings: { readonly: "1", max_execution_time: 15 },
  });
  return createClickHouseUsage({
    sitesOf,
    query: async (query, query_params) => (await client.query({ query, query_params, format: "JSONEachRow" })).json<Record<string, unknown>>(),
  });
}

// One runtime per server process, kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamBilling?: BillingRuntime };

export function billing(): BillingRuntime {
  const env = process.env;
  g.__logbeamBilling ??= createBillingFromEnv(env, {
    db: env.DATABASE_URL ? sharedPool(env.DATABASE_URL) : undefined,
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
