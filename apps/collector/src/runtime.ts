import {
  createBillingService,
  createPostgresBillingStore,
  createPostgresSavedUsageStore,
  createQuotaGate,
  DEFAULT_CATALOG,
  savedUsage,
} from "@logbeam/billing";
import {
  createPostgresRevenueKeyStore,
  createPostgresRevenueWebhookStore,
  createRevenueWebhookLookup,
  createSecretBox,
  parseSecretKey,
  createPostgresExclusionStore,
  createPostgresSiteSignalStore,
  createPostgresSiteStore,
  createSignalRecorder,
  createSiteLookup,
  looksLikeRevenueKey,
  revenueKeyLookupSource,
  type Pool as SitePool,
} from "@logbeam/sites";
import type { CollectorDeps } from "./collect";
import { insertEvents } from "./clickhouse";
import type { IngestdConfig } from "./ingestd";

type Env = Record<string, string | undefined>;

/**
 * How long a site (with its exclusion rules) and a revenue key are reused before Postgres is asked again. Ten minutes,
 * not one: every Postgres read wakes the database, and hosted Postgres (Neon) bills, or on its free plan counts against
 * 100 hours a month, for every minute it is awake. With a one-minute cache, any steady trickle of visits kept it awake
 * around the clock. A changed origin, a new exclusion rule or a revoked key now applies within ten minutes.
 */
export const DEFAULT_SITE_CACHE_MS = 10 * 60_000;

/** At most one site-health signal write per site and signal per collector instance this often. Site health reads them hourly. */
export const SIGNAL_WRITE_INTERVAL_MS = 30 * 60_000;

export interface RuntimeConfig {
  port: number;
  databaseUrl: string;
  clickhouse: { url: string; user: string; password: string; database: string };
  hashSecret: string;
  /** Plan limits (hosted cloud). Off by default so self-hosted installs have no caps. */
  billing: boolean;
  siteCacheMs: number;
  /** Opens payment providers' webhook signing secrets (LOGBEAM_SECRETS_KEY, same value as the web app). Null turns /v1/webhooks off. */
  secretsKey: Buffer | null;
  /** Self-hosting: write through the Go ingestion service (INGESTD_URL, INGESTD_TOKEN) instead of straight into ClickHouse. */
  ingestd: IngestdConfig | null;
}

/**
 * What the host already provides, so the matching settings may be left out. On Cloudflare the Hyperdrive
 * binding is the Postgres address and the events queue replaces the ClickHouse writes (ingestd writes them).
 */
export interface ProvidedByHost {
  /** Postgres comes from a binding (Hyperdrive): DATABASE_URL is optional. */
  database?: boolean;
  /** Rows go on a queue, never straight to ClickHouse: the CLICKHOUSE_* settings are optional. */
  eventsQueue?: boolean;
}

/** Reads and checks env once at startup, so a misconfigured collector fails fast instead of per request. */
export function readConfig(env: Env = process.env, provided: ProvidedByHost = {}): RuntimeConfig {
  const required = [provided.database ? null : "DATABASE_URL", provided.eventsQueue ? null : "CLICKHOUSE_URL", "LOGBEAM_HASH_SECRET"];
  const missing = required.filter((k): k is string => k !== null && !env[k]);
  if (missing.length) throw new Error(`collector: missing ${missing.join(", ")}`);
  if (env.LOGBEAM_HASH_SECRET!.length < 32) throw new Error("collector: LOGBEAM_HASH_SECRET must be at least 32 characters");
  const cache = Number(env.LOGBEAM_SITE_CACHE_MS ?? DEFAULT_SITE_CACHE_MS);
  const secretsKey = parseSecretKey(env.LOGBEAM_SECRETS_KEY);
  if (env.LOGBEAM_SECRETS_KEY && !secretsKey) throw new Error("collector: LOGBEAM_SECRETS_KEY must be 32 bytes in base64 (openssl rand -base64 32)");
  if (env.INGESTD_URL && (env.INGESTD_TOKEN ?? "").length < 32) throw new Error("collector: INGESTD_URL needs INGESTD_TOKEN, the same value as ingestd's (at least 32 characters)");
  return {
    port: Number(env.PORT ?? 8787),
    databaseUrl: env.DATABASE_URL ?? "",
    clickhouse: {
      url: env.CLICKHOUSE_URL ?? "",
      user: env.CLICKHOUSE_USER ?? "default",
      password: env.CLICKHOUSE_PASSWORD ?? "",
      database: env.CLICKHOUSE_DATABASE ?? "logbeam",
    },
    hashSecret: env.LOGBEAM_HASH_SECRET!,
    billing: env.LOGBEAM_BILLING === "1",
    siteCacheMs: Number.isFinite(cache) && cache >= 0 ? cache : DEFAULT_SITE_CACHE_MS,
    secretsKey,
    ingestd: env.INGESTD_URL ? { url: env.INGESTD_URL, token: env.INGESTD_TOKEN! } : null,
  };
}

/**
 * Builds the collector's dependencies: sites and revenue keys from Postgres through a cache (no per-event query),
 * rows inserted into ClickHouse, and, when billing is on, billing's quota gate (cached per workspace).
 */
export function buildDeps(cfg: RuntimeConfig, pool: SitePool, log: (msg: string, err?: unknown) => void = console.error): CollectorDeps {
  const sites = createPostgresSiteStore(pool);
  // Each site's exclusion rules load with it and share its cache, so a new rule applies within siteCacheMs.
  const lookup = createSiteLookup(sites, { ttlMs: cfg.siteCacheMs, exclusions: createPostgresExclusionStore(pool), onError: (e) => log("site lookup failed", e) });

  // Revenue keys are cached the same way, so a revoked key stops working within the cache time.
  const revenueLookup = createSiteLookup(revenueKeyLookupSource(createPostgresRevenueKeyStore(pool)), {
    ttlMs: cfg.siteCacheMs,
    accepts: looksLikeRevenueKey,
    onError: (e) => log("revenue key lookup failed", e),
  });

  const deps: CollectorDeps = {
    getSite: (key) => lookup.get(key),
    getRevenueSite: (key) => revenueLookup.get(key),
    enqueue: (rows) => insertEvents(cfg.clickhouse, rows),
    hashSecret: cfg.hashSecret,
    // Refusals and Product mode tags without ids, for the site health notices: one small write per site and
    // signal every half hour at most (each write wakes Postgres), and a failure never touches the visit.
    signal: createSignalRecorder(createPostgresSiteSignalStore(pool), { intervalMs: SIGNAL_WRITE_INTERVAL_MS, onError: (e) => log("site signal write failed", e) }),
    // One line per batch with events left out, so a tag sending something wrong is visible in the logs.
    onRejected: (siteId, rejected) =>
      console.warn(`collector: left out ${rejected.length} event(s) for site ${siteId}: ${[...new Set(rejected.map((r) => r.error))].join(", ")}`),
  };
  // Webhook deliveries are rare next to page views, so they are looked up without a cache: a disconnected provider stops at once.
  if (cfg.secretsKey) deps.getRevenueWebhook = createRevenueWebhookLookup(createPostgresRevenueWebhookStore(pool), createSecretBox(cfg.secretsKey));

  if (cfg.billing) {
    const billing = createBillingService({
      store: createPostgresBillingStore(pool),
      catalog: DEFAULT_CATALOG,
      // The month's count the website saved (hourly and on page loads), not a ClickHouse count:
      // one indexed Postgres read per workspace a minute, and the collector needs no ClickHouse read access.
      usage: savedUsage(createPostgresSavedUsageStore(pool)),
    });
    const gate = createQuotaGate({
      workspaceOfSite: (siteId) => sites.getWorkspaceIdForSite(siteId),
      status: (ws) => billing.getStatus(ws),
      onError: (e, siteId) => log(`quota check failed for ${siteId}`, e),
    });
    deps.allowCollection = (siteId) => gate.allows(siteId);
  }
  return deps;
}
