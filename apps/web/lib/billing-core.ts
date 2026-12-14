import {
  DEFAULT_CATALOG,
  createBillingService,
  createDodoProvider,
  createMemoryBillingStore,
  createPolarProvider,
  createPostgresBillingStore,
  missingProducts,
  parseDodoProducts,
  parsePolarProducts,
  type BillingService,
  type DodoConfig,
  type PaymentProvider,
  type PolarConfig,
  type PlanCatalog,
  type Queryable,
  type Result,
  type UsageSource,
  type WebhookError,
  type WebhookOutcome,
} from "@logbeam/billing";
import { spanRange } from "./range";
import type { StatsSource } from "./stats/types";

type Env = Record<string, string | undefined>;

export interface BillingRuntime {
  service: BillingService;
  catalog: PlanCatalog;
  /** True on LogBeam Cloud (a payment provider configured). False on self-hosted builds, which have no plans or limits. */
  enabled: boolean;
  /** Which payment provider sells the plans, or null when billing is off. */
  provider: BillingProviderName | null;
  /** Providers that sell nothing new but still serve the subscriptions they sold (their settings are still set). */
  retired: BillingProviderName[];
}

export type BillingProviderName = "polar" | "dodo";

/**
 * The provider's required variables, all or none: a partial config throws at boot rather than failing at the
 * first checkout. Returns false when none are set.
 */
function complete(env: Env, label: string, vars: readonly string[]): boolean {
  const set = vars.filter((k) => env[k]);
  if (set.length === 0) return false;
  if (set.length < vars.length) throw new Error(`Incomplete ${label} config: set all of ${vars.join(", ")} (missing ${vars.filter((k) => !env[k]).join(", ")})`);
  return true;
}

const DODO_VARS = ["DODO_API_KEY", "DODO_WEBHOOK_SECRET", "DODO_PRODUCTS"] as const;
const POLAR_VARS = ["POLAR_ACCESS_TOKEN", "POLAR_WEBHOOK_SECRET", "POLAR_PRODUCTS"] as const;

/** Dodo config from env, or null when none of the Dodo variables are set. */
export function dodoConfigFromEnv(env: Env): DodoConfig | null {
  if (!complete(env, "Dodo", DODO_VARS)) return null;
  const mode = env.DODO_MODE ?? "test";
  if (mode !== "test" && mode !== "live") throw new Error('DODO_MODE must be "test" or "live"');
  return { apiKey: env.DODO_API_KEY!, webhookSecret: env.DODO_WEBHOOK_SECRET!, mode, products: parseDodoProducts(env.DODO_PRODUCTS!) };
}

/** Polar config from env, or null when none of the Polar variables are set. */
export function polarConfigFromEnv(env: Env): PolarConfig | null {
  if (!complete(env, "Polar", POLAR_VARS)) return null;
  const mode = env.POLAR_MODE ?? "sandbox";
  if (mode !== "sandbox" && mode !== "production") throw new Error('POLAR_MODE must be "sandbox" or "production"');
  return { accessToken: env.POLAR_ACCESS_TOKEN!, webhookSecret: env.POLAR_WEBHOOK_SECRET!, mode, products: parsePolarProducts(env.POLAR_PRODUCTS!) };
}

export type ProviderSetup = { name: "polar"; config: PolarConfig } | { name: "dodo"; config: DodoConfig };

/**
 * The payment provider that sells LogBeam's plans: Polar or Dodo, whichever is configured, or null when neither is
 * (self-hosted). With both configured, BILLING_PROVIDER ("polar" or "dodo") must say which one sells; the other
 * keeps serving its existing subscribers (retiredProvidersFromEnv).
 */
export function providerFromEnv(env: Env): ProviderSetup | null {
  const choice = env.BILLING_PROVIDER?.trim() || null;
  if (choice !== null && choice !== "polar" && choice !== "dodo") throw new Error('BILLING_PROVIDER must be "polar" or "dodo"');
  const polar = polarConfigFromEnv(env);
  const dodo = dodoConfigFromEnv(env);
  if (choice === "polar") {
    if (!polar) throw new Error(`BILLING_PROVIDER is "polar" but ${POLAR_VARS.join(", ")} are not set`);
    return { name: "polar", config: polar };
  }
  if (choice === "dodo") {
    if (!dodo) throw new Error(`BILLING_PROVIDER is "dodo" but ${DODO_VARS.join(", ")} are not set`);
    return { name: "dodo", config: dodo };
  }
  if (polar && dodo) throw new Error('Both Polar and Dodo are configured: set BILLING_PROVIDER to "polar" or "dodo"');
  if (polar) return { name: "polar", config: polar };
  if (dodo) return { name: "dodo", config: dodo };
  return null;
}

/**
 * The configured providers that do not sell (BILLING_PROVIDER chose the other one). They keep serving the plans they
 * sold before the switch, so moving sales from Polar to Dodo (or back) never strands a paying customer: their
 * renewals, plan changes, cancellation and portal keep working until the subscription ends.
 */
export function retiredProvidersFromEnv(env: Env, selling: ProviderSetup | null): ProviderSetup[] {
  if (!selling) return [];
  const others: ProviderSetup[] = [];
  if (selling.name !== "polar") {
    const polar = polarConfigFromEnv(env);
    if (polar) others.push({ name: "polar", config: polar });
  }
  if (selling.name !== "dodo") {
    const dodo = dodoConfigFromEnv(env);
    if (dodo) others.push({ name: "dodo", config: dodo });
  }
  return others;
}

const PRODUCTS_VAR: Record<BillingProviderName, string> = { polar: "POLAR_PRODUCTS", dodo: "DODO_PRODUCTS" };

function createProvider(setup: ProviderSetup): PaymentProvider {
  return setup.name === "polar" ? createPolarProvider(setup.config) : createDodoProvider(setup.config);
}

export function createBillingFromEnv(env: Env, deps: { db?: Queryable; usage: UsageSource; catalog?: PlanCatalog }): BillingRuntime {
  const catalog = deps.catalog ?? DEFAULT_CATALOG;
  const setup = providerFromEnv(env);
  if (setup) {
    const missing = missingProducts(catalog, setup.config.products);
    if (missing.length) throw new Error(`${PRODUCTS_VAR[setup.name]} has no product for ${missing.join(", ")}`);
  }
  // A retired provider only maps the products it already sold, so a plan added since needs no product there.
  const retired = retiredProvidersFromEnv(env, setup);
  const store = deps.db ? createPostgresBillingStore(deps.db) : createMemoryBillingStore();
  const service = createBillingService({
    store,
    catalog,
    usage: deps.usage,
    provider: setup ? createProvider(setup) : undefined,
    retiredProviders: retired.map(createProvider),
    onWarning: (message, detail) => console.warn(`[billing] ${message}`, detail),
  });
  return { service, catalog, enabled: !!setup, provider: setup?.name ?? null, retired: retired.map((r) => r.name) };
}

/**
 * Usage counted through the dashboard's StatsSource (page views only). Used in demo mode, where there is
 * no ClickHouse; production counts every billable event with createClickHouseUsage.
 */
export function statsUsage(stats: StatsSource, sitesOf: (workspaceId: string) => Promise<string[]>): UsageSource {
  return {
    async countEvents(workspaceId, from, to) {
      const sites = await sitesOf(workspaceId);
      const counts = await Promise.all(sites.map((s) => stats.summary(s, spanRange(from, to))));
      return counts.reduce((n, c) => n + c.pageviews, 0);
    },
  };
}

/** HTTP answer for a webhook delivery. Non-2xx makes the provider retry, so only answer it when a retry could help. */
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
 * Absolute base URL for links that leave the app (the provider's return URL). Production must set LOGBEAM_APP_URL,
 * because the Host header is client-controlled; development falls back to the request's host.
 */
export function appUrl(env: Env, h: { get(name: string): string | null }): string {
  if (env.LOGBEAM_APP_URL) return env.LOGBEAM_APP_URL.replace(/\/+$/, "");
  if (env.NODE_ENV === "production") throw new Error("Set LOGBEAM_APP_URL (e.g. https://app.logbeam.io) for billing links");
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
