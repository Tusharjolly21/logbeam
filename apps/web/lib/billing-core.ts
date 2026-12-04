import {
  DEFAULT_CATALOG,
  createBillingService,
  createDodoProvider,
  createMemoryBillingStore,
  createPostgresBillingStore,
  parseDodoProducts,
  type BillingService,
  type DodoConfig,
  type PlanCatalog,
  type Queryable,
  type Result,
  type UsageSource,
  type WebhookError,
  type WebhookOutcome,
} from "@logbeam/billing";
import type { StatsSource } from "./stats/types";

type Env = Record<string, string | undefined>;

export interface BillingRuntime {
  service: BillingService;
  catalog: PlanCatalog;
  /** True on LogBeam Cloud (Dodo configured). False on self-hosted builds, which have no plans or limits. */
  enabled: boolean;
}

const DODO_VARS = ["DODO_API_KEY", "DODO_WEBHOOK_SECRET", "DODO_PRODUCTS"] as const;

/**
 * Dodo config from env, or null when none of the Dodo variables are set (self-hosted).
 * A partial config throws at boot rather than failing at the first checkout.
 */
export function dodoConfigFromEnv(env: Env): DodoConfig | null {
  const set = DODO_VARS.filter((k) => env[k]);
  if (set.length === 0) return null;
  if (set.length < DODO_VARS.length) {
    throw new Error(`Incomplete Dodo config: set all of ${DODO_VARS.join(", ")} (missing ${DODO_VARS.filter((k) => !env[k]).join(", ")})`);
  }
  const mode = env.DODO_MODE ?? "test";
  if (mode !== "test" && mode !== "live") throw new Error('DODO_MODE must be "test" or "live"');
  return { apiKey: env.DODO_API_KEY!, webhookSecret: env.DODO_WEBHOOK_SECRET!, mode, products: parseDodoProducts(env.DODO_PRODUCTS!) };
}

export function createBillingFromEnv(env: Env, deps: { db?: Queryable; usage: UsageSource; catalog?: PlanCatalog }): BillingRuntime {
  const catalog = deps.catalog ?? DEFAULT_CATALOG;
  const dodo = dodoConfigFromEnv(env);
  if (dodo) {
    const missing = catalog.plans.flatMap((p) => (["month", "year"] as const).filter((i) => !dodo.products.some((x) => x.planId === p.id && x.interval === i)).map((i) => `${p.id}:${i}`));
    if (missing.length) throw new Error(`DODO_PRODUCTS has no product for ${missing.join(", ")}`);
  }
  const store = deps.db ? createPostgresBillingStore(deps.db) : createMemoryBillingStore();
  const service = createBillingService({
    store,
    catalog,
    usage: deps.usage,
    provider: dodo ? createDodoProvider(dodo) : undefined,
    onWarning: (message, detail) => console.warn(`[billing] ${message}`, detail),
  });
  return { service, catalog, enabled: !!dodo };
}

/**
 * Usage counted through the dashboard's StatsSource (page views only). Used in demo mode, where there is
 * no ClickHouse; production counts every billable event with createClickHouseUsage.
 */
export function statsUsage(stats: StatsSource, sitesOf: (workspaceId: string) => Promise<string[]>): UsageSource {
  return {
    async countEvents(workspaceId, from, to) {
      const sites = await sitesOf(workspaceId);
      const counts = await Promise.all(sites.map((s) => stats.summary(s, { preset: "custom", start: from, end: to, interval: "day" })));
      return counts.reduce((n, c) => n + c.pageviews, 0);
    },
  };
}

/** HTTP answer for a webhook delivery. Non-2xx makes Dodo retry, so only answer it when a retry could help. */
export function webhookResponse(result: Result<WebhookOutcome, WebhookError | "billing_disabled">): { status: number; body: Record<string, string> } {
  if (result.ok) return { status: 200, body: { outcome: result.value } };
  switch (result.error) {
    case "invalid_signature":
      return { status: 401, body: { error: result.error } };
    case "billing_disabled":
      return { status: 404, body: { error: result.error } };
    case "invalid_payload":
    case "unknown_product":
      return { status: 400, body: { error: result.error } };
  }
}

/**
 * Absolute base URL for links that leave the app (Dodo's return URL). Production must set LOGBEAM_APP_URL,
 * because the Host header is client-controlled; development falls back to the request's host.
 */
export function appUrl(env: Env, h: { get(name: string): string | null }): string {
  if (env.LOGBEAM_APP_URL) return env.LOGBEAM_APP_URL.replace(/\/+$/, "");
  if (env.NODE_ENV === "production") throw new Error("Set LOGBEAM_APP_URL (e.g. https://app.logbeam.io) for billing links");
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
