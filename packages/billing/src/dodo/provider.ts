import type { BillingInterval } from "../plans";
import type { CheckoutRequest, ParseResult, PaymentProvider, ProviderEvent } from "../ports";
import type { SubscriptionStatus } from "../subscription";
import { DEFAULT_TOLERANCE_SEC, verifyWebhookSignature } from "./signature";

/** One Dodo product per plan and interval, created in the Dodo dashboard. */
export interface DodoProduct {
  productId: string;
  planId: string;
  interval: BillingInterval;
}

export interface DodoConfig {
  /** Secret API key. Server only; never sent to the browser. */
  apiKey: string;
  /** "whsec_..." signing secret of the webhook endpoint. */
  webhookSecret: string;
  mode: "test" | "live";
  products: readonly DodoProduct[];
  fetch?: typeof fetch;
  now?: () => Date;
  toleranceSec?: number;
}

export const DODO_BASE_URL = { test: "https://test.dodopayments.com", live: "https://live.dodopayments.com" } as const;

export class DodoApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Parses the DODO_PRODUCTS env value: a JSON array of { productId, planId, interval }. Throws on bad config. */
export function parseDodoProducts(json: string): DodoProduct[] {
  const raw: unknown = JSON.parse(json);
  if (!Array.isArray(raw)) throw new Error("DODO_PRODUCTS must be a JSON array");
  const seen = new Set<string>();
  return raw.map((p, i) => {
    const r = p as Partial<DodoProduct>;
    if (typeof r.productId !== "string" || !r.productId || typeof r.planId !== "string" || (r.interval !== "month" && r.interval !== "year")) {
      throw new Error(`DODO_PRODUCTS[${i}] needs productId, planId and interval ("month" or "year")`);
    }
    const key = `${r.planId}:${r.interval}`;
    if (seen.has(key)) throw new Error(`DODO_PRODUCTS has two products for ${key}`);
    seen.add(key);
    return { productId: r.productId, planId: r.planId, interval: r.interval };
  });
}

/**
 * Dodo subscription status to LogBeam status. "pending" (checkout not finished) carries no state change.
 * "failed" means the first payment never succeeded, so the subscription never started.
 */
const STATUS: Record<string, Exclude<SubscriptionStatus, "trialing"> | null> = {
  active: "active",
  past_due: "past_due",
  on_hold: "on_hold",
  paused: "on_hold",
  cancelled: "cancelled",
  expired: "expired",
  failed: "expired",
  pending: null,
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const date = (v: unknown): Date | null => {
  const s = str(v);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function createDodoProvider(cfg: DodoConfig): PaymentProvider {
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? (() => new Date());
  const byPlan = new Map(cfg.products.map((p) => [`${p.planId}:${p.interval}`, p]));
  const byProduct = new Map(cfg.products.map((p) => [p.productId, p]));

  return {
    name: "dodo",

    async createCheckout(req: CheckoutRequest) {
      const product = byPlan.get(`${req.planId}:${req.interval}`);
      if (!product) throw new Error(`no Dodo product configured for ${req.planId}:${req.interval}`);
      const res = await doFetch(`${DODO_BASE_URL[cfg.mode]}/checkouts`, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          product_cart: [{ product_id: product.productId, quantity: 1 }],
          customer: { email: req.customerEmail },
          return_url: req.returnUrl,
          // Echoed back on subscription webhooks so we can tie the subscription to the workspace.
          metadata: { workspace_id: req.workspaceId, plan_id: req.planId, interval: req.interval },
        }),
      });
      if (!res.ok) throw new DodoApiError(res.status, `Dodo checkout failed with ${res.status}`);
      const body: unknown = await res.json();
      const url = isObj(body) ? str(body.checkout_url) : null;
      if (!url) throw new DodoApiError(res.status, "Dodo checkout response had no checkout_url");
      return { url };
    },

    async parseWebhook(headers, rawBody): Promise<ParseResult> {
      const sig = await verifyWebhookSignature(cfg.webhookSecret, headers, rawBody, now(), cfg.toleranceSec ?? DEFAULT_TOLERANCE_SEC);
      if (!sig.ok) return { ok: false, error: "invalid_signature" };

      let payload: unknown;
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return { ok: false, error: "invalid_payload" };
      }
      if (!isObj(payload) || !str(payload.type) || !isObj(payload.data)) return { ok: false, error: "invalid_payload" };
      const type = payload.type as string;
      const ignored: ProviderEvent = { kind: "ignored", eventId: sig.id, type };
      if (!type.startsWith("subscription.")) return { ok: true, event: ignored };

      const d = payload.data;
      const subscriptionId = str(d.subscription_id);
      const dodoStatus = str(d.status);
      const occurredAt = date(payload.timestamp);
      if (!subscriptionId || !dodoStatus || !occurredAt) return { ok: false, error: "invalid_payload" };
      const status = STATUS[dodoStatus];
      if (status === undefined) return { ok: false, error: "invalid_payload" };
      if (status === null) return { ok: true, event: ignored };

      const product = byProduct.get(str(d.product_id) ?? "");
      if (!product) return { ok: false, error: "unknown_product" };
      const metadata = isObj(d.metadata) ? d.metadata : {};
      const customer = isObj(d.customer) ? d.customer : {};

      return {
        ok: true,
        event: {
          kind: "subscription",
          eventId: sig.id,
          occurredAt,
          workspaceId: str(metadata.workspace_id),
          providerSubscriptionId: subscriptionId,
          providerCustomerId: str(customer.customer_id),
          planId: product.planId,
          interval: product.interval,
          status,
          currentPeriodEnd: date(d.next_billing_date),
        },
      };
    },
  };
}
