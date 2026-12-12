import type { BillingInterval } from "../plans";
import { parseProductMap, type ProviderProduct } from "../product-map";
import { ProviderConflictError, type ChangePlanRequest, type ChangeTiming, type CheckoutRequest, type ParseResult, type PaymentProvider, type ProviderEvent } from "../ports";
import type { ScheduledChange, SubscriptionStatus } from "../subscription";
import { checkoutBody, POLAR_API_URL, polarErrorReason, type PolarMode } from "./api-shapes";
import { verifyPolarSignature } from "./signature";
import { DEFAULT_TOLERANCE_SEC } from "@logbeam/shared";

/** One Polar product per plan and interval, created by the Polar setup workflow. */
export type PolarProduct = ProviderProduct;

export interface PolarConfig {
  /** Organization access token ("polar_oat_..."). Server only; never sent to the browser. */
  accessToken: string;
  /** Signing secret of the webhook endpoint. */
  webhookSecret: string;
  mode: PolarMode;
  products: readonly PolarProduct[];
  fetch?: typeof fetch;
  now?: () => Date;
  toleranceSec?: number;
}

export class PolarApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Parses the POLAR_PRODUCTS env value: a JSON array of { productId, planId, interval }. Throws on bad config. */
export const parsePolarProducts = (json: string): PolarProduct[] => parseProductMap(json, "POLAR_PRODUCTS");

/**
 * Polar subscription status to LogBeam status.
 * - trialing: a card trial; LogBeam calls it active with a trial end (see inCardTrial).
 * - incomplete: checkout not finished, no state change. incomplete_expired: the first payment never succeeded.
 * - unpaid: renewal retries ran out, access stops (on_hold). paused: no access while paused.
 * - canceled: the subscription has ended (a cancellation waiting for the period end stays "active" with
 *   cancel_at_period_end). Mapped to cancelled with its end date, so access stops exactly when Polar ended it.
 */
const STATUS: Record<string, Exclude<SubscriptionStatus, "trialing"> | null> = {
  trialing: "active",
  active: "active",
  past_due: "past_due",
  unpaid: "on_hold",
  paused: "on_hold",
  canceled: "cancelled",
  incomplete_expired: "expired",
  incomplete: null,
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

/**
 * How Polar bills a plan change, by when it applies (Polar's proration_behavior).
 * - now: "invoice", charge the prorated difference at once (upgrades). A declined card fails the request (402),
 *   so the customer stays on the plan they paid for.
 * - period_end: "next_period", the change waits for the renewal and charges nothing now (downgrades).
 * - trial: "prorate", nothing is charged now; the trial ends on the same day and the new plan is charged then.
 */
const PRORATION: Record<ChangeTiming, string> = {
  now: "invoice",
  period_end: "next_period",
  trial: "prorate",
};

/**
 * Statuses where Polar refused because of the subscription's state, so nothing changed and a retry later can work:
 * 402 the card was declined for the prorated charge, 403 the subscription is cancelled or inactive, 409 another
 * update is still pending.
 */
const CONFLICT_STATUSES = new Set([402, 403, 409]);

export function createPolarProvider(cfg: PolarConfig): PaymentProvider {
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? (() => new Date());
  const byPlan = new Map(cfg.products.map((p) => [`${p.planId}:${p.interval}`, p]));
  const byProduct = new Map(cfg.products.map((p) => [p.productId, p]));

  const productFor = (planId: string, interval: BillingInterval): PolarProduct => {
    const product = byPlan.get(`${planId}:${interval}`);
    if (!product) throw new Error(`no Polar product configured for ${planId}:${interval}`);
    return product;
  };

  /** One authenticated call. Returns the response for the caller to read; the body is never logged. */
  const call = (method: string, path: string, body?: unknown): Promise<Response> =>
    doFetch(`${POLAR_API_URL[cfg.mode]}${path}`, {
      method,
      headers: { authorization: `Bearer ${cfg.accessToken}`, accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  /** Throws for a refused request, with Polar's reason in the message so the server log says what to fix. */
  const fail = async (res: Response, what: string): Promise<never> => {
    const reason = await polarErrorReason(res);
    if (CONFLICT_STATUSES.has(res.status)) throw new ProviderConflictError(`Polar refused ${what} (${res.status}: ${reason})`);
    throw new PolarApiError(res.status, `Polar ${what} failed with ${res.status}: ${reason}`);
  };

  const patchSubscription = async (id: string, body: unknown, what: string): Promise<void> => {
    const res = await call("PATCH", `/v1/subscriptions/${encodeURIComponent(id)}`, body);
    if (!res.ok) await fail(res, what);
  };

  return {
    name: "polar",

    async changePlan(req: ChangePlanRequest) {
      const product = productFor(req.planId, req.interval);
      // A new update replaces one that was scheduled, so a later upgrade drops a waiting downgrade.
      await patchSubscription(req.providerSubscriptionId, { product_id: product.productId, proration_behavior: PRORATION[req.timing] }, "plan change");
    },

    async cancelScheduledChange(providerSubscriptionId) {
      await patchSubscription(providerSubscriptionId, { pending_update: null }, "cancelling a scheduled change");
    },

    async setCancelAtPeriodEnd(providerSubscriptionId, cancel) {
      await patchSubscription(providerSubscriptionId, { cancel_at_period_end: cancel }, cancel ? "cancellation" : "resuming the subscription");
    },

    async createPortalSession({ providerCustomerId, returnUrl }) {
      const res = await call("POST", "/v1/customer-sessions/", { customer_id: providerCustomerId, return_url: returnUrl });
      if (!res.ok) await fail(res, "portal session");
      const body: unknown = await res.json();
      const url = isObj(body) ? str(body.customer_portal_url) : null;
      if (!url) throw new PolarApiError(res.status, "Polar portal response had no customer_portal_url");
      return { url };
    },

    async createCheckout(req: CheckoutRequest) {
      const product = productFor(req.planId, req.interval);
      const res = await call(
        "POST",
        "/v1/checkouts/",
        checkoutBody({
          productId: product.productId,
          customerEmail: req.customerEmail,
          successUrl: req.returnUrl,
          trialDays: req.trialDays,
          customerIpAddress: req.customerIpAddress,
          currency: req.currency,
          metadata: { workspace_id: req.workspaceId, plan_id: req.planId, interval: req.interval },
        }),
      );
      if (!res.ok) throw new PolarApiError(res.status, `Polar checkout failed with ${res.status}: ${await polarErrorReason(res)}`);
      const body: unknown = await res.json();
      const url = isObj(body) ? str(body.url) : null;
      if (!url) throw new PolarApiError(res.status, "Polar checkout response had no url");
      return { url };
    },

    async parseWebhook(headers, rawBody): Promise<ParseResult> {
      const sig = await verifyPolarSignature(cfg.webhookSecret, headers, rawBody, now(), cfg.toleranceSec ?? DEFAULT_TOLERANCE_SEC);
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
      const subscriptionId = str(d.id);
      const polarStatus = str(d.status);
      // When the subscription last changed orders its events, so a retried older delivery never overwrites newer
      // state. A fresh subscription has no modified_at yet.
      const occurredAt = date(d.modified_at) ?? date(d.created_at) ?? date(payload.timestamp);
      if (!subscriptionId || !polarStatus || !occurredAt) return { ok: false, error: "invalid_payload" };
      const status = STATUS[polarStatus];
      if (status === undefined) return { ok: false, error: "invalid_payload" };
      if (status === null) return { ok: true, event: ignored };

      const product = byProduct.get(str(d.product_id) ?? (isObj(d.product) ? str(d.product.id) : null) ?? "");
      if (!product) return { ok: false, error: "unknown_product" };

      const scheduledChange = (v: unknown): ScheduledChange | null => {
        if (!isObj(v)) return null;
        const target = byProduct.get(str(v.product_id) ?? "");
        const effectiveAt = date(v.applies_at);
        // A change to a product we do not sell is not ours to show; the webhook that applies it will say "unknown_product".
        return target && effectiveAt ? { planId: target.planId, interval: target.interval, effectiveAt } : null;
      };

      const metadata = isObj(d.metadata) ? d.metadata : {};
      const customer = isObj(d.customer) ? d.customer : {};
      // An ended subscription stops at the moment Polar ended it (period end, or at once when revoked).
      const currentPeriodEnd = status === "cancelled" ? (date(d.ended_at) ?? date(d.ends_at) ?? date(d.current_period_end)) : date(d.current_period_end);

      return {
        ok: true,
        event: {
          kind: "subscription",
          eventId: sig.id,
          occurredAt,
          workspaceId: str(metadata.workspace_id),
          providerSubscriptionId: subscriptionId,
          providerCustomerId: str(d.customer_id) ?? str(customer.id),
          planId: product.planId,
          interval: product.interval,
          status,
          currentPeriodEnd,
          trialEndsAt: date(d.trial_end),
          cancelAtPeriodEnd: d.cancel_at_period_end === true && status !== "cancelled",
          scheduledChange: scheduledChange(d.pending_update),
        },
      };
    },
  };
}
