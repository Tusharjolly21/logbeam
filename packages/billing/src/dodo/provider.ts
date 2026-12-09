import type { BillingInterval } from "../plans";
import { ProviderConflictError, type ChangePlanRequest, type ChangeTiming, type CheckoutRequest, type ParseResult, type PaymentProvider, type ProviderEvent } from "../ports";
import type { ScheduledChange, SubscriptionStatus } from "../subscription";
import { checkoutBody, dodoErrorReason } from "./api-shapes";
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

const DAY_MS = 24 * 60 * 60 * 1000;

/** End of a subscription's free trial: created_at plus trial_period_days. Null without a trial. */
const trialEnd = (d: Obj): Date | null => {
  const days = d.trial_period_days;
  const created = date(d.created_at);
  if (typeof days !== "number" || !Number.isInteger(days) || days <= 0 || !created) return null;
  return new Date(created.getTime() + days * DAY_MS);
};

/**
 * How Dodo bills a plan change, by when it applies.
 * - now: charge the prorated difference at once (upgrades).
 * - period_end: bill the new price at the renewal (downgrades; the mode Dodo's own portal uses).
 * - trial: no charge and the trial end date stays (every LogBeam product has the trial, which this mode needs).
 */
const PRORATION: Record<ChangeTiming, string> = {
  now: "prorated_immediately",
  period_end: "full_immediately",
  trial: "prorated_immediately_keep_cycle",
};

/** Dodo answers 409 for a change already in flight and 422 for a subscription that cannot change now. */
const CONFLICT_STATUSES = new Set([409, 422]);

export function createDodoProvider(cfg: DodoConfig): PaymentProvider {
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? (() => new Date());
  const byPlan = new Map(cfg.products.map((p) => [`${p.planId}:${p.interval}`, p]));
  const byProduct = new Map(cfg.products.map((p) => [p.productId, p]));

  const productFor = (planId: string, interval: BillingInterval): DodoProduct => {
    const product = byPlan.get(`${planId}:${interval}`);
    if (!product) throw new Error(`no Dodo product configured for ${planId}:${interval}`);
    return product;
  };

  /** One authenticated call. Returns the response for the caller to read; the body is never logged. */
  const call = (method: string, path: string, body?: unknown): Promise<Response> =>
    doFetch(`${DODO_BASE_URL[cfg.mode]}${path}`, {
      method,
      headers: { authorization: `Bearer ${cfg.apiKey}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  /** Throws for a refused request, with Dodo's reason in the message so the server log says what to fix. */
  const fail = async (res: Response, what: string): Promise<never> => {
    const reason = await dodoErrorReason(res);
    if (CONFLICT_STATUSES.has(res.status)) throw new ProviderConflictError(`Dodo refused ${what} (${res.status}: ${reason})`);
    throw new DodoApiError(res.status, `Dodo ${what} failed with ${res.status}: ${reason}`);
  };

  const subPath = (id: string) => `/subscriptions/${encodeURIComponent(id)}`;

  return {
    name: "dodo",

    async changePlan(req: ChangePlanRequest) {
      const product = productFor(req.planId, req.interval);
      const res = await call("POST", `${subPath(req.providerSubscriptionId)}/change-plan`, {
        product_id: product.productId,
        quantity: 1,
        proration_billing_mode: PRORATION[req.timing],
        effective_at: req.timing === "period_end" ? "next_billing_date" : "immediately",
        // A declined card must leave the customer on the plan they have, not on one they did not pay for.
        on_payment_failure: "prevent_change",
        cancel_scheduled_change_plan: true,
      });
      if (!res.ok) await fail(res, "plan change");
    },

    async cancelScheduledChange(providerSubscriptionId) {
      const res = await call("DELETE", `${subPath(providerSubscriptionId)}/change-plan/scheduled`);
      // 404 means nothing was scheduled, which is the state the caller wants.
      if (!res.ok && res.status !== 404) await fail(res, "cancelling a scheduled change");
    },

    async setCancelAtPeriodEnd(providerSubscriptionId, cancel) {
      const res = await call("PATCH", subPath(providerSubscriptionId), { cancel_at_next_billing_date: cancel });
      if (!res.ok) await fail(res, cancel ? "cancellation" : "resuming the subscription");
    },

    async createPortalSession({ providerCustomerId, returnUrl }) {
      const qs = new URLSearchParams({ return_url: returnUrl });
      const res = await call("POST", `/customers/${encodeURIComponent(providerCustomerId)}/customer-portal/session?${qs}`);
      if (!res.ok) await fail(res, "portal session");
      const body: unknown = await res.json();
      const url = isObj(body) ? str(body.link) : null;
      if (!url) throw new DodoApiError(res.status, "Dodo portal response had no link");
      return { url };
    },

    async createCheckout(req: CheckoutRequest) {
      const product = productFor(req.planId, req.interval);
      const res = await call(
        "POST",
        "/checkouts",
        checkoutBody({
          productId: product.productId,
          customerEmail: req.customerEmail,
          returnUrl: req.returnUrl,
          trialDays: req.trialDays,
          metadata: { workspace_id: req.workspaceId, plan_id: req.planId, interval: req.interval },
        }),
      );
      if (!res.ok) throw new DodoApiError(res.status, `Dodo checkout failed with ${res.status}: ${await dodoErrorReason(res)}`);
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

      const scheduledChange = (v: unknown): ScheduledChange | null => {
        if (!isObj(v)) return null;
        const target = byProduct.get(str(v.product_id) ?? "");
        const effectiveAt = date(v.effective_at);
        // A change to a product we do not sell is not ours to show; the webhook that applies it will say "unknown_product".
        return target && effectiveAt ? { planId: target.planId, interval: target.interval, effectiveAt } : null;
      };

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
          trialEndsAt: trialEnd(d),
          cancelAtPeriodEnd: d.cancel_at_next_billing_date === true,
          scheduledChange: scheduledChange(d.scheduled_change),
        },
      };
    },
  };
}
