import { randomBytes } from "node:crypto";
import type { SecretBox } from "./secret-box";
import type { Site, SiteStore } from "./types";

/**
 * A payment provider sends purchases and refunds straight to LogBeam (a webhook), so a site does
 * not have to call POST /v1/revenue itself. Each connection has a public endpoint id in its URL
 * (`lb_wh_<22 base64url chars>`) and the provider's signing secret, kept encrypted: unlike our own
 * keys it has to be read back to check each delivery's signature.
 */
export const REVENUE_PROVIDERS = ["dodo", "stripe", "polar"] as const;
export type RevenueProvider = (typeof REVENUE_PROVIDERS)[number];

export const REVENUE_PROVIDER_NAMES: Record<RevenueProvider, string> = { dodo: "Dodo Payments", stripe: "Stripe", polar: "Polar" };

export const WEBHOOK_ID_PREFIX = "lb_wh_";
const WEBHOOK_ID_RE = /^lb_wh_[A-Za-z0-9_-]{22}$/;
/** Signing secrets as the providers show them: "whsec_" and base64 (Dodo, Polar) or letters and digits (Stripe, older Polar). */
const SIGNING_SECRET_RE = /^whsec_[A-Za-z0-9+/_-]{16,}={0,2}$/;

export const newWebhookId = (): string => WEBHOOK_ID_PREFIX + randomBytes(16).toString("base64url");
export const looksLikeWebhookId = (value: string): boolean => WEBHOOK_ID_RE.test(value);
export const isRevenueProvider = (value: unknown): value is RevenueProvider => (REVENUE_PROVIDERS as readonly unknown[]).includes(value);

export interface RevenueWebhookInfo {
  provider: RevenueProvider;
  webhookId: string;
  /** False until the provider's signing secret is saved; deliveries are refused until then. */
  hasSecret: boolean;
  createdAt: Date;
}

/** What the collector needs for one delivery: whose it is and the secret to check it with. */
export interface RevenueWebhookTarget {
  site: Pick<Site, "id" | "mode">;
  provider: RevenueProvider;
  signingSecret: string;
}

/** Persistence port. One connection per site and provider. */
export interface RevenueWebhookStore {
  /** Creates the site's connection to the provider with this endpoint id, unless it already has one. */
  create(siteId: string, provider: RevenueProvider, webhookId: string): Promise<void>;
  /** Saves the sealed secret on an existing connection. False when there is none. */
  setSecret(siteId: string, provider: RevenueProvider, sealedSecret: string): Promise<boolean>;
  /** The connection's site and sealed secret (null before one is saved), or null for an unknown id or a deleted site. */
  getByWebhookId(webhookId: string): Promise<{ site: Pick<Site, "id" | "mode">; provider: RevenueProvider; sealedSecret: string | null } | null>;
  list(siteId: string): Promise<RevenueWebhookInfo[]>;
  /** True when a connection existed. */
  remove(siteId: string, provider: RevenueProvider): Promise<boolean>;
}

export type RevenueWebhookError = "not_found" | "not_created" | "invalid_secret" | "needs_product_mode";
export type RevenueWebhookResult<T> = { ok: true; value: T } | { ok: false; error: RevenueWebhookError };

/**
 * Connecting takes two steps, because the provider shows its signing secret only once the endpoint
 * URL is added there: create the endpoint (LogBeam's URL), then save the secret the provider shows.
 */
export function createRevenueWebhookService(sites: Pick<SiteStore, "get">, store: RevenueWebhookStore, box: SecretBox) {
  const productSite = async (workspaceId: string, siteId: string): Promise<RevenueWebhookError | null> => {
    const site = await sites.get(workspaceId, siteId);
    if (!site) return "not_found";
    return site.mode === "product" ? null : "needs_product_mode";
  };
  const find = async (siteId: string, provider: RevenueProvider) => (await store.list(siteId)).find((c) => c.provider === provider) ?? null;

  return {
    /** The site's endpoint for the provider, made on first call. Calling again returns the same URL id. */
    async createEndpoint(workspaceId: string, siteId: string, provider: RevenueProvider): Promise<RevenueWebhookResult<RevenueWebhookInfo>> {
      const refused = await productSite(workspaceId, siteId);
      if (refused) return { ok: false, error: refused };
      await store.create(siteId, provider, newWebhookId());
      const saved = await find(siteId, provider);
      return saved ? { ok: true, value: saved } : { ok: false, error: "not_created" };
    },

    /** Saves (or replaces) the provider's signing secret. The endpoint URL does not change. */
    async saveSecret(workspaceId: string, siteId: string, provider: RevenueProvider, signingSecret: string): Promise<RevenueWebhookResult<RevenueWebhookInfo>> {
      const refused = await productSite(workspaceId, siteId);
      if (refused) return { ok: false, error: refused };
      const secret = signingSecret.trim();
      if (!SIGNING_SECRET_RE.test(secret)) return { ok: false, error: "invalid_secret" };
      if (!(await store.setSecret(siteId, provider, box.seal(secret)))) return { ok: false, error: "not_created" };
      const saved = await find(siteId, provider);
      return saved ? { ok: true, value: saved } : { ok: false, error: "not_created" };
    },

    async list(workspaceId: string, siteId: string): Promise<RevenueWebhookResult<RevenueWebhookInfo[]>> {
      if (!(await sites.get(workspaceId, siteId))) return { ok: false, error: "not_found" };
      return { ok: true, value: await store.list(siteId) };
    },

    async disconnect(workspaceId: string, siteId: string, provider: RevenueProvider): Promise<RevenueWebhookResult<true>> {
      if (!(await sites.get(workspaceId, siteId))) return { ok: false, error: "not_found" };
      await store.remove(siteId, provider);
      return { ok: true, value: true };
    },
  };
}

export type RevenueWebhookService = ReturnType<typeof createRevenueWebhookService>;

/**
 * For the collector: the site and the opened secret behind an endpoint id. Null for an id that
 * does not look like one, an unknown id, or a secret that no longer opens (the key changed).
 */
export function createRevenueWebhookLookup(store: Pick<RevenueWebhookStore, "getByWebhookId">, box: SecretBox) {
  return async (webhookId: string): Promise<RevenueWebhookTarget | null> => {
    if (!looksLikeWebhookId(webhookId)) return null;
    const hit = await store.getByWebhookId(webhookId);
    if (!hit?.sealedSecret) return null;
    const signingSecret = box.open(hit.sealedSecret);
    return signingSecret ? { site: hit.site, provider: hit.provider, signingSecret } : null;
  };
}

/** For tests and demo mode. `findSite` resolves a site id, so a deleted site's endpoint stops working. */
export function createMemoryRevenueWebhookStore(
  findSite: (siteId: string) => Promise<Pick<Site, "id" | "mode"> | null>,
  now: () => Date = () => new Date(),
): RevenueWebhookStore {
  const rows = new Map<string, { siteId: string; provider: RevenueProvider; sealedSecret: string | null; createdAt: Date }>();
  const find = (siteId: string, provider: RevenueProvider) => [...rows.values()].find((r) => r.siteId === siteId && r.provider === provider);
  return {
    async create(siteId, provider, webhookId) {
      if (!find(siteId, provider)) rows.set(webhookId, { siteId, provider, sealedSecret: null, createdAt: now() });
    },
    async setSecret(siteId, provider, sealedSecret) {
      const hit = find(siteId, provider);
      if (hit) hit.sealedSecret = sealedSecret;
      return Boolean(hit);
    },
    async getByWebhookId(webhookId) {
      const r = rows.get(webhookId);
      const site = r ? await findSite(r.siteId) : null;
      return r && site ? { site, provider: r.provider, sealedSecret: r.sealedSecret } : null;
    },
    async list(siteId) {
      return [...rows]
        .filter(([, r]) => r.siteId === siteId)
        .map(([webhookId, r]) => ({ provider: r.provider, webhookId, hasSecret: r.sealedSecret !== null, createdAt: r.createdAt }))
        .sort((a, b) => a.provider.localeCompare(b.provider));
    },
    async remove(siteId, provider) {
      const hit = [...rows].find(([, r]) => r.siteId === siteId && r.provider === provider);
      if (hit) rows.delete(hit[0]);
      return Boolean(hit);
    },
  };
}
