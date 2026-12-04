import "server-only";
import { createClickHouseUsage, type UsageSource } from "@logbeam/billing";
import { createClient } from "@clickhouse/client";
import { createBillingFromEnv, statsUsage, type BillingRuntime } from "./billing-core";
import { poolFor } from "./db";
import { selfHostedSiteLimit } from "./sites-core";
import { siteStore } from "./sites";
import { getStatsSource } from "./stats";

/** Sites whose events count toward a workspace's pooled usage. */
const sitesOf = (workspaceId: string) => siteStore().listSiteIds(workspaceId);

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
